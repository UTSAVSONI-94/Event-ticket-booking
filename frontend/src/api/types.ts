// Monetary JSON responses are strings. Request bounds can also be JSON numbers.
export type DecimalString = string
export type UserRole = 'user' | 'admin'
export type BookingStatus = 'confirmed' | 'cancelled'

export interface User {
  id: number
  name: string
  email: string
  role: UserRole
}

export interface LoginRequest {
  email: string
  password: string
}

export interface RegistrationRequest extends LoginRequest {
  name: string
}

export interface AccessToken {
  access_token: string
  token_type: 'bearer'
  user: User
}

export interface EventDetailsRequest {
  event_code: string
  name: string
  venue: string
  category: string
  event_datetime: string
  ticket_price: DecimalString | number
}

export interface CreateEventRequest extends EventDetailsRequest {
  seats_available: number
}

export interface EventView extends Omit<CreateEventRequest, 'ticket_price'> {
  id: number
  ticket_price: DecimalString
  created_at: string
  updated_at: string
}

export interface EventSearchParams {
  name?: string
  venue?: string
  category?: string
  start_date?: string
  end_date?: string
  min_price?: DecimalString | number
  max_price?: DecimalString | number
}

export interface BookTicketsRequest {
  tickets: number
}

export interface AddSeatsRequest {
  seats: number
}

export interface BookingView {
  id: number
  user_id: number
  event_id: number
  tickets: number
  total_price: DecimalString
  booked_at: string
  status: BookingStatus
}

export type BookingEvent = Pick<
  EventView,
  'id' | 'event_code' | 'name' | 'venue' | 'category' | 'event_datetime'
>

export interface BookingHistoryView extends BookingView {
  event: BookingEvent
}

export interface ValidationIssue {
  loc: (string | number)[]
  msg: string
  type: string
}

export interface ApiErrorResponse {
  detail: string | ValidationIssue[]
}
