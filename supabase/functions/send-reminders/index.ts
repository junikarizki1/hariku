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
    entityType: "event" | "task" | "habit",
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
    entityType: "event" | "task" | "habit",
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

  return new Response(
    JSON.stringify({ ok: true, sentCount, skippedCount, timestamp: now.toISOString() }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
});
