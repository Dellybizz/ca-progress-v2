# Client data fetching and caching 6.03

Use the shared TanStack Query browser client for public, credential-free JSON reads that benefit from reuse across route transitions. The provider is mounted by the feature and creates a fresh client during server rendering. Keep entries in memory only. Key each query by its data owner and every request input. Pass the query's AbortSignal to the fetch. Set freshness, retention and retry behavior for each resource.

The first consumer is the published ICAI catalogue in My Study Files and the official resource collection. Its key includes the endpoint, including any alternate API base. Search, filters and level selection operate on the loaded catalogue. The same endpoint shares a pending request and reuses fresh results for one minute. Unused results are eligible for eviction after five minutes. Stale results can refresh on remount, focus or reconnect. The catalogue retains its explicit Retry action and does not automatically retry failed requests.

Keep the public catalogue endpoint credential-free with its current HTTP no-store policy. The query cache holds only published catalogue metadata. Account-specific bookmarks and reading history keep their existing account scope. Server-rendered Resources, authorization, strict exams, file bytes and offline sync keep their existing data paths. Before migrating any authenticated query, define the account key and how outstanding requests and cached records are discarded when the account changes.

Database impact: none. Storybook exercises the production component through initial failure, explicit retry, fresh-cache reuse after closing and reopening, and an alternate endpoint.
