// Supabase Edge Function: send-reminders
// Dipicu setiap menit oleh pg_cron untuk mengirim pengingat Web Push (acara, tugas, kebiasaan)

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";
import { RRule } from "npm:rrule@2.8.1";

interface PushSubscriptionRow {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const VAPID_PUBLIC_KEY = Deno.env.get("VAPID_PUBLIC_KEY") ?? "";
const VAPID_PRIVATE_KEY = Deno.env.get("VAPID_PRIVATE_KEY") ?? "";
const VAPID_SUBJECT = Deno.env.get("VAPID_SUBJECT") ?? "mailto:admin@hariku.app";

if (VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY) {
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
}

Deno.serve(async (req) => {
  // Validasi opsional secret header jika dipanggil dari pg_cron
  const cronSecret = Deno.env.get("CRON_SECRET");
  if (cronSecret) {
    const authHeader = req.headers.get("Authorization");
    if (authHeader !== `Bearer ${cronSecret}` && authHeader !== `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
    }
  }

  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
    return new Response(
      JSON.stringify({ error: "VAPID keys belum dikonfigurasi di Edge Function secrets" }),
      { status: 500, headers: { "Content-Type": "application/json" } },
    );
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  const now = new Date();
  const windowEnd = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const lookbackStart = new Date(now.getTime() - 2 * 60 * 1000);

  let sentCount = 0;
  let skippedCount = 0;

  async function sendToUser(
    userId: string,
    payload: { title: string; body: string; url: string; tag: string },
  ) {
    const { data: subs } = await supabase
      .from("push_subscriptions")
      .select("id, user_id, endpoint, p256dh, auth")
      .eq("user_id", userId);

    if (!subs || subs.length === 0) return false;

    let anySent = false;
    for (const sub of subs as PushSubscriptionRow[]) {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          JSON.stringify(payload),
        );
        anySent = true;
      } catch (err: unknown) {
        const statusCode = (err as { statusCode?: number })?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          await supabase.from("push_subscriptions").delete().eq("id", sub.id);
        }
      }
    }
    return anySent;
  }

  async function alreadyDelivered(
    entityType: "event" | "task" | "habit" | "focus",
    entityId: string,
    occurrenceAtIso: string,
    offsetMinutes: number,
  ) {
    const { data } = await supabase
      .from("reminder_deliveries")
      .select("id")
      .eq("entity_type", entityType)
      .eq("entity_id", entityId)
      .eq("occurrence_at", occurrenceAtIso)
      .eq("offset_minutes", offsetMinutes)
      .maybeSingle();
    return Boolean(data);
  }

  async function markDelivered(
    userId: string,
    entityType: "event" | "task" | "habit" | "focus",
    entityId: string,
    occurrenceAtIso: string,
    offsetMinutes: number,
  ) {
    await supabase.from("reminder_deliveries").insert({
      user_id: userId,
      entity_type: entityType,
      entity_id: entityId,
      occurrence_at: occurrenceAtIso,
      offset_minutes: offsetMinutes,
    });
  }

  // 1. Cek tugas dengan tenggat dan reminder_offsets
  const { data: tasks } = await supabase
    .from("tasks")
    .select("id, user_id, title, due_at, reminder_offsets")
    .is("deleted_at", null)
    .neq("status", "done")
    .not("due_at", "is", null)
    .gte("due_at", lookbackStart.toISOString())
    .lte("due_at", windowEnd.toISOString());

  for (const task of tasks ?? []) {
    const offsets: number[] = task.reminder_offsets ?? [];
    if (!task.due_at || offsets.length === 0) continue;
    const dueMs = new Date(task.due_at).getTime();

    for (const offset of offsets) {
      const triggerAt = dueMs - offset * 60 * 1000;
      if (triggerAt <= now.getTime() && triggerAt >= now.getTime() - 2 * 60 * 1000) {
        const delivered = await alreadyDelivered("task", task.id, task.due_at, offset);
        if (delivered) {
          skippedCount++;
          continue;
        }
        const ok = await sendToUser(task.user_id, {
          title: offset === 0 ? "Tenggat Tugas Sekarang" : `Pengingat Tugas (${offset} mnt lagi)`,
          body: task.title,
          url: "/tugas",
          tag: `task-${task.id}-${offset}`,
        });
        if (ok) {
          await markDelivered(task.user_id, "task", task.id, task.due_at, offset);
          sentCount++;
        }
      }
    }
  }

  // 2. Cek acara (termasuk berulang lewat RRULE)
  const { data: events } = await supabase
    .from("events")
    .select("id, user_id, title, starts_at, rrule, rrule_until, exceptions, reminder_offsets")
    .is("deleted_at", null)
    .lte("starts_at", windowEnd.toISOString());

  for (const ev of events ?? []) {
    const offsets: number[] = ev.reminder_offsets ?? [];
    if (offsets.length === 0) continue;

    const occurrences: Date[] = [];
    if (ev.rrule) {
      try {
        const rule = RRule.fromString(ev.rrule);
        const options = { ...rule.origOptions, dtstart: new Date(ev.starts_at) };
        if (ev.rrule_until && !options.until) {
          options.until = new Date(ev.rrule_until);
        }
        const fullRule = new RRule(options);
        const between = fullRule.between(lookbackStart, windowEnd, true);
        const exSet = new Set((ev.exceptions ?? []).map((x: string) => new Date(x).getTime()));
        for (const dt of between) {
          if (!exSet.has(dt.getTime())) occurrences.push(dt);
        }
      } catch {
        occurrences.push(new Date(ev.starts_at));
      }
    } else {
      occurrences.push(new Date(ev.starts_at));
    }

    for (const occ of occurrences) {
      const occIso = occ.toISOString();
      for (const offset of offsets) {
        const triggerAt = occ.getTime() - offset * 60 * 1000;
        if (triggerAt <= now.getTime() && triggerAt >= now.getTime() - 2 * 60 * 1000) {
          const delivered = await alreadyDelivered("event", ev.id, occIso, offset);
          if (delivered) {
            skippedCount++;
            continue;
          }
          const ok = await sendToUser(ev.user_id, {
            title: offset === 0 ? "Acara Dimulai Sekarang" : `Pengingat Jadwal (${offset} mnt lagi)`,
            body: ev.title,
            url: "/jadwal",
            tag: `event-${ev.id}-${offset}`,
          });
          if (ok) {
            await markDelivered(ev.user_id, "event", ev.id, occIso, offset);
            sentCount++;
          }
        }
      }
    }
  }

  // 3. Cek kebiasaan dengan reminder_time
  const { data: habits } = await supabase
    .from("habits")
    .select("id, user_id, name, schedule_days, reminder_time")
    .is("deleted_at", null)
    .eq("archived", false)
    .not("reminder_time", "is", null);

  if (habits && habits.length > 0) {
    const userIds = Array.from(new Set(habits.map((h) => h.user_id)));
    const { data: settingsRows } = await supabase
      .from("user_settings")
      .select("user_id, timezone")
      .in("user_id", userIds);
    const tzByUser = new Map<string, string>();
    for (const row of settingsRows ?? []) {
      tzByUser.set(row.user_id, row.timezone || "Asia/Jakarta");
    }

    for (const habit of habits) {
      const tz = tzByUser.get(habit.user_id) ?? "Asia/Jakarta";
      const hhmm = String(habit.reminder_time).slice(0, 5);
      if (!/^\d{2}:\d{2}$/.test(hhmm)) continue;

      try {
        const localParts = new Intl.DateTimeFormat("en-CA", {
          timeZone: tz,
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
          weekday: "short",
        }).formatToParts(now);
        const getPart = (t: string) =>
          localParts.find((p) => p.type === t)?.value ?? "";
        const localTime = `${getPart("hour")}:${getPart("minute")}`;
        const localDate = `${getPart("year")}-${getPart("month")}-${getPart("day")}`;
        const weekdayMap: Record<string, number> = {
          Sun: 0,
          Mon: 1,
          Tue: 2,
          Wed: 3,
          Thu: 4,
          Fri: 5,
          Sat: 6,
        };
        const dayIdx = weekdayMap[getPart("weekday")] ?? now.getDay();
        const scheduledDays: number[] = habit.schedule_days ?? [0, 1, 2, 3, 4, 5, 6];
        if (!scheduledDays.includes(dayIdx)) continue;

        const [targetH, targetM] = hhmm.split(":").map(Number);
        const [curH, curM] = localTime.split(":").map(Number);
        const diffMins = curH * 60 + curM - (targetH * 60 + targetM);
        if (diffMins >= 0 && diffMins <= 2) {
          const occIso = new Date(`${localDate}T${hhmm}:00Z`).toISOString();
          const delivered = await alreadyDelivered("habit", habit.id, occIso, 0);
          if (delivered) {
            skippedCount++;
            continue;
          }
          const ok = await sendToUser(habit.user_id, {
            title: "Pengingat Kebiasaan",
            body: `${habit.name} (${hhmm})`,
            url: "/kebiasaan",
            tag: `habit-${habit.id}-${localDate}`,
          });
          if (ok) {
            await markDelivered(habit.user_id, "habit", habit.id, occIso, 0);
            sentCount++;
          }
        }
      } catch {
        // Abaikan jika zona waktu tidak valid
      }
    }
  }

  // 4. Cek timer fokus aktif yang baru selesai saat aplikasi ditutup
  const { data: activeTimers } = await supabase
    .from("active_timer")
    .select("user_id, kind, started_at, planned_seconds, paused_total_seconds")
    .is("paused_at", null);

  for (const t of activeTimers ?? []) {
    const endMs =
      new Date(t.started_at).getTime() +
      (t.planned_seconds + t.paused_total_seconds) * 1000;
    if (endMs <= now.getTime() && endMs >= lookbackStart.getTime()) {
      const endIso = new Date(endMs).toISOString();
      const delivered = await alreadyDelivered("focus", t.user_id, endIso, 0);
      if (delivered) {
        skippedCount++;
        continue;
      }
      const body =
        t.kind === "focus"
          ? "Sesi fokus selesai! Saatnya istirahat."
          : "Waktu istirahat selesai! Siap fokus lagi.";
      const ok = await sendToUser(t.user_id, {
        title: "Hariku Timer",
        body,
        url: "/fokus",
        tag: `focus-${t.user_id}-${endIso}`,
      });
      if (ok) {
        await markDelivered(t.user_id, "focus", t.user_id, endIso, 0);
        sentCount++;
      }
    }
  }

  return new Response(
    JSON.stringify({ ok: true, sentCount, skippedCount, timestamp: now.toISOString() }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
});
