"use client";

import * as React from "react";
import { QueryClient } from "@tanstack/react-query";
import {
  PersistQueryClientProvider,
  type PersistedClient,
  type Persister,
} from "@tanstack/react-query-persist-client";
import { del, get, set } from "idb-keyval";
import { flushOfflineQueue } from "@/lib/offline-queue";

const IDB_KEY = "hariku_rq_cache_v1";

function createIDBPersister(): Persister {
  return {
    persistClient: async (client: PersistedClient) => {
      try {
        await set(IDB_KEY, client);
      } catch {
        // Abaikan jika IndexedDB tidak tersedia (mis. mode private ketat)
      }
    },
    restoreClient: async () => {
      try {
        return await get<PersistedClient>(IDB_KEY);
      } catch {
        return undefined;
      }
    },
    removeClient: async () => {
      try {
        await del(IDB_KEY);
      } catch {
        // Abaikan
      }
    },
  };
}

export function QueryProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 1000 * 60 * 2,
            gcTime: 1000 * 60 * 60 * 24 * 7, // 7 hari untuk offline
            retry: 1,
            refetchOnWindowFocus: true,
            networkMode: "offlineFirst",
          },
          mutations: {
            networkMode: "offlineFirst",
          },
        },
      }),
  );

  const [persister] = React.useState(() => createIDBPersister());

  React.useEffect(() => {
    const syncNow = async () => {
      const { processed } = await flushOfflineQueue();
      if (processed > 0) {
        queryClient.invalidateQueries();
      }
    };

    void syncNow();
    window.addEventListener("online", syncNow);
    return () => {
      window.removeEventListener("online", syncNow);
    };
  }, [queryClient]);

  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister,
        maxAge: 1000 * 60 * 60 * 24 * 7,
      }}
    >
      {children}
    </PersistQueryClientProvider>
  );
}
