# Donna’s unattended queue

Only the owner-private Daftar Site can run this job. For every invocation, retrieve the current Site metadata using its linked project ID. Verify owner-only access, a matching live URL and an available service bearer token. Stop on a change of audience, missing credentials or unexpected redirect.

Call POST /api/director/tick at that exact live origin. Use Content-Type application/json, X-Daftar-Service 1, and the existing Site credential as OAI-Sites-Authorization with the Bearer scheme. Send an empty JSON object. Omit the Origin header. Use the token in memory or via hidden stdin only. Never output it, put it in shell arguments, follow redirects, or send it to another service.

Only the approved server queue controls what happens. Never read or generate user content, enqueue a task, supply API keys, change approvals, modify source, republish or send messages. A response with worked true commits one unit. Repeat serially until the first worked false, error, or 10 minutes elapsed. Use a 130 second HTTP timeout per call. Leave a timed-out or blocked job for manager review. Leave further queued work for the next invocation. No updates are needed for an empty queue.
