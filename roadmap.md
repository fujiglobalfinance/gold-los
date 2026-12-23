# Fuji Gold Loan — remaining work

## Done in this pass

- Password recovery: username only in step 1, mobile number shown masked, one time code never displayed, separate "new password" step, success popup.
- Sign in screen: new logo/name block, gold-outline background, plain-language content.
- Sidebar: animated red count on Pending Approvals and Pending Disbursal.
- Placeholders cleaned (no firstname.lastname).

## Open

- Settings: separate "Rate per gram" from "Gold Rate", richer copy, remove Super User wording, full edit of a user (username, names, role, mobile, status).
- Dashboard: card redesign, disbursement trend filter (3/5/7/15/30/60/90/180 days), extra trend charts.
- Loan wizard: gold value as per today's rate, eligible loan amount = sum of asset amounts, drop 75% LTV, remove formula note, tooltips instead of helper text, image-only ornament photos, customer photo preview, marital status after mother's name, single address field with state/district lists, KYC preview + 5 MB image/PDF validation, editable FG0GL loan id with duplicate check, packet number, default branch Bhilwara Head Office, loan amount cap.
- Charges: processing fee 0.5% + 18% GST, renewal 0.25% + 18% GST, percentages editable in Settings, net payable = loan − charges, numeric-only account number.
- Review step: full preview, "Repayment Schedule" rename, submit toast to Credit Manager.
- Disbursal: cash denominations or mandatory transaction id.
- Servicing: interest collection, part payment, reschedule, part release, foreclosure (multiple payments), renewal as new loan id.
- Documents/PDF receipts and statements, report exports.
- Live SMS needs provider credentials (SMS_API_URL, SMS_API_KEY).
