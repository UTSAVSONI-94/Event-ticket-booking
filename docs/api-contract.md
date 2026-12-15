# Event Ticket Booking API contract

Local base URL is `http://127.0.0.1:8000`. Interactive documentation is at
`/docs` and the generated OpenAPI schema is at `/openapi.json`.
Send JSON for operations with a request body. All event and booking endpoints
require `Authorization: Bearer <access_token>`. Login returns an HS256 JWT
valid for 30 minutes. `GET /api/auth/me` requires the same bearer header and
returns the current profile for session restoration. Admin checks use the role
stored in PostgreSQL.

For browser integration, set `CORS_ALLOWED_ORIGINS` to a JSON array of explicit
HTTP or HTTPS origins, such as `["http://localhost:5173"]`. The default empty
array permits same-origin access only. Allowed cross-origin requests can use
the Authorization and Content-Type headers.

## Operations

| Method and path | Access | Request | Success | Other errors |
|---|---|---|---|---|
| `POST /api/auth/register` | Public | `name`, `email`, `password` | 201 User | 409 email already registered |
| `POST /api/auth/login` | Public | `email`, `password` | 200 Token | 401 invalid credentials |
| `GET /api/auth/me` | Signed in | None | 200 User | 401 missing or invalid token |
| `POST /api/events` | Admin | Event detail fields and `seats_available` | 201 Event | 409 duplicate event code |
| `GET /api/events` | Signed in | None | 200 Event array | |
| `GET /api/events/search` | Signed in | Optional query filters below | 200 Event array | |
| `PUT /api/events/{id}` | Admin | All six event detail fields | 200 Event | 404 missing event, 409 duplicate event code |
| `DELETE /api/events/{id}` | Admin | None | 204 empty | 404 missing event, 409 booking history exists |
| `POST /api/events/{id}/book` | Signed in | `{"tickets": 2}` | 201 Booking | 404 missing event, 409 started event or insufficient seats |
| `POST /api/events/{id}/add-seats` | Admin | `{"seats": 50}` | 200 Event | 404 missing event, 409 inventory limit |
| `GET /api/bookings/me` | Signed in | None | 200 Booking history array | |
| `POST /api/bookings/{id}/cancel` | Booking owner | None | 200 Booking history entry | 403 wrong owner, 404 missing booking, 409 already cancelled, started event, or inventory limit |

All protected operations return 401 for missing or invalid credentials. The
admin operations also return 403 for non-admin users. Invalid request bodies,
path parameters, or search bounds return 422. IDs are integers.

## Request and response fields

- **Registration.** Provide a non-empty name, valid email, and password of
  12–128 characters. Email is normalized. Public registration creates a regular
  user. A supplied `role` is rejected.
- **User.** `id`, `name`, `email`, `role` (`user` or `admin`).
- **Token.** `access_token`, `token_type` (`bearer`), and `user` (User).
- **Event detail fields.** `event_code` (unique, up to 128 characters), `name`,
  `venue`, `category`, `event_datetime` (ISO timestamp with an explicit offset),
  and `ticket_price` (non-negative decimal with up to two fractional digits).
  Create also requires `seats_available` as a non-negative JSON integer.
  PUT replaces the detail fields and rejects `seats_available`. Use add-seats to
  increase remaining inventory. `seats` is a positive JSON integer.
- **Book tickets.** Send a JSON integer from 1 to 5 as `tickets`. The limit
  applies per booking. Counts above five return HTTP 422. If a valid count
  exceeds remaining inventory, the API returns HTTP 409.
- **Event.** All six detail fields, plus `id`, `seats_available`, `created_at`,
  and `updated_at`. Monetary responses are decimal strings and timestamps use UTC.
- **Booking.** `id`, `user_id`, `event_id`, `tickets`, `total_price` (decimal
  string fixed at booking), `booked_at` (original UTC timestamp), and `status`
  (`confirmed` or `cancelled`).
- **Booking history entry.** Booking fields plus `event` with current `id`,
  `event_code`, `name`, `venue`, `category`, and `event_datetime`. History includes
  both statuses, newest first by `booked_at` and then descending ID. An owner may
  cancel a confirmed booking only before the event starts.

## Search and inventory

| Query parameter | Matching |
|---|---|
| `name`, `venue` | Case-insensitive literal substring |
| `category` | Case-insensitive whole value |
| `start_date`, `end_date` | Inclusive. A date-only value uses the start or end of its UTC day. A timestamp needs an explicit offset. |
| `min_price`, `max_price` | Inclusive, non-negative decimal bounds |

Filters combine with AND. Reversed ranges return 422. List and search return
upcoming events sorted by start time and ID, including sold-out events. Search
without filters matches list. Empty search results and empty history return
`[]`.

Booking and cancellation each use one PostgreSQL transaction to update
inventory and booking state. An event is ineligible at its exact start time.
Cancellation restores its original ticket count once. Deletion preserves
booking history by rejecting events with bookings.

## Error bodies

401, 403, 404, and 409 return `{"detail":"message"}`. A 401 response also
includes `WWW-Authenticate: Bearer`. Validation returns 422 with entries shaped
as `{"detail":[{"loc":["body","tickets"],"msg":"…","type":"…"}]}`. Passwords,
password hashes, signing keys, and database credentials are excluded from API
responses. A successful 204 response has no body.
