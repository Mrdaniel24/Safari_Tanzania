# Safari Tanzania billing design

## Business rules

Hotels pay a monthly subscription and Safari Tanzania earns a fixed TZS amount per paid booking. One booking can contain several room types, units and nights. It generates one commission, independent of those quantities and of the room price. Subscription fees and commission are separate billing entries. The fee schedule should be configurable by plan, with effective dates. Amounts and commercial policies require approval before activation.

## Records

| Record | Purpose |
| --- | --- |
| Billing account | Links a hotel owner to the payer and the properties covered by the subscription. Which properties share a subscription is configurable. |
| Plan version | Stores monthly price, fixed booking fee, currency, effective date and covered booking channels. Existing charges retain their original amounts. |
| Subscription and period | Stores the assigned plan and billing periods with start, end and renewal dates. Each period has one invoice entry. |
| Commission | Stores one entry per booking, the property, channel, applicable plan version and fixed price captured at booking creation. |
| Invoice and lines | Identifies the payer, period, due date, line amounts and balance. Subscription and commission lines keep their own references. |
| Billing payment and allocations | Records payment against hotel invoices separately from traveler payments. Supports reconciliation by provider transaction reference. |
| Billing adjustments and audit events | Records credits, reversals and plan changes with the actor, reason, timestamp and original reference. |

Use DECIMAL amounts in TZS, database uniqueness for booking commissions, subscription periods and external payment references, and transactions for financial state changes. Add migrations under sql/migrations and update the clean schema for fresh installs. Preserve existing bookings and payments. New billing starts from an agreed effective date without retroactive fees unless explicitly approved.

## Booking and payment flow

1. The traveler creates a booking through the marketplace or the hotel website. Save the channel on the booking and retain the fee applicable at that time.
2. Keep the reservation pending payment. When the payment provider confirms the transaction, verify the reference, currency and amount against the booking before marking it paid.
3. In the same database transaction, record the confirmed payment and post the fixed commission if the channel is billable. An already processed provider confirmation returns the existing result. Demo payments never generate live commission.
4. An unpaid cancellation releases inventory and creates no payable commission. For paid bookings, a refund request leaves the original payment and fee traceable. Once the refund is verified, apply the configured commission credit policy. Any credit after invoicing becomes a separate adjustment on the hotel account. Partial refunds never imply a percentage-based commission.
5. At renewal, create the subscription entry once. Bill accrued commissions on the hotel statement as separate lines. This design leaves the traveler room price independent of hotel fees, pending a decision on settlement.

## Portal responsibilities

- Hotel owner sees the plan, renewal date, covered properties, subscription invoice, commission breakdown, credits and outstanding balance for their own account.
- A billing permission allows authorized staff to manage plans, review balances, verify settlements and approve adjustments. Existing administrator restrictions on traveler booking and payment details are preserved unless an explicit role change is approved.
- Schedule renewal and payment reminders through the notification queue, with one event per recipient and billing milestone.

## Decisions before activation

Confirm the monthly subscription price and fixed TZS fee, whether direct hotel and PMS bookings generate commission, when full and partial refunds qualify for a commission credit, the grace period and what happens to new reservations when a subscription lapses. Confirm whether commissions are invoiced to hotels or deducted from payouts under the provider arrangement. The design uses hotel invoicing as its starting assumption. Existing paid reservations should remain accessible when a subscription lapses.

## Acceptance checks

- A paid booking with multiple rooms and nights generates one commission at the captured fixed price.
- Duplicate or simultaneous provider confirmations generate one payment and one commission.
- Unpaid cancellations and demo payments create no live commission.
- Full and partial refunds follow the configured policy and are auditable after invoicing.
- Renewal retries create one subscription charge per period. A plan change leaves historical charges unchanged.
- Owners can access only their own billing data, and authorized finance staff can reconcile invoices without opening traveler records.
