## 1. Local startup
Dedicated v2 stores and weight selection.
## 2. Preview review
1. Loopback binding
2. Proxy Host mismatch
3. Wrong scheme
4. Existing records should stay private
5. CLI model path missing
6. Wake needs stable launcher
7. No verification of actor
8. Token mode precedence
9. Viewer should not change roles
10. Cross-site requests must fail
## 3. Hosted origin gate
Added proxy origin and scope checks. Hostname test revealed delimiter mismatch.
## 4. Proxy test findings
1. Incorrect preview hostname separator
2. Host header alone is not external authentication
3. Need verified owner-only portal
4. Non-origin API requests need browser check
5. No paid keys in automatic startup
6. Disable classic routes
7. No bundled weights
8. Prevent stale role when socket reconnects
9. Use fresh AI activity store
10. Verify actual nonloopback response
## 5. Authenticated preview startup
Port 3000 responds off loopback. Exact configured preview origin authorized, cross-origin denied, only owner portal. Unauthenticated live URL returns ChatGPT sign-in. Restart on wake registered.
