# Great Art Classics – integration verification
Run the read-only verifier on Node 22+ in an authorized environment with the
project's existing variables. No keys or connection strings should be pasted
into chat, committed to GitHub, or written to an audit report.

In a repository checkout linked to the correct Vercel project, the owner can use:
```sh
vercel env run -e production -- npm run verify:integrations
```
This runs the command using environment variables without intentionally writing them
to a file. It does not deploy or update settings. If the Vercel environment
blocks export of sensitive variables, leave them protected and inspect the provider
dashboards instead. Review and share only the redacted report, not environment
variables or credentials.

The output distinguishes configuration presence from provider GET checks. Stripe
prices must be active USD monthly prices at the advertised amounts. Confirm the
account belongs to Great Art Classics and verify webhook signing configuration
separately. Printful product titles and every matched size need review; a matching
size by itself is not proof the product ID is correct. A Resend send-only key may
reject a domains GET without being invalid. Ship24 is checked for configuration
only so tracking credits are not consumed. Neither a successful read nor a
successful preview deployment proves a real order will be fulfilled.

The verifier only performs provider GET requests and a database SELECT 1. It
does not send messages, create orders, charge cards, modify payment settings,
create database objects, enable SMS, or change sync. Keep SMS and artwork sync
disabled and GoHighLevel unconfigured. Do not run a real end-to-end order until
the owner separately authorizes it.


## Shared Stripe account isolation

Tiguana is shared with MyTrace. Do not alter account-level branding, statement
descriptor, payout settings, payment method settings, MyTrace products, or the
existing MyTrace webhook. Great Art Classics checkout sessions and payments carry
`store=greatartclassics` metadata. The webhook acknowledges unrelated and test
events without database access. Subscription lifecycle changes are scoped to
the exact subscription, not a shared Stripe customer.

Before activating membership checkout, provision three separate active monthly USD
prices on Great Art Classics products ($9.99 Explorer, $19.99 Collector, $49.99
Patron), a separate Great Art Classics billing portal configuration
(`STRIPE_GAC_PORTAL_CONFIGURATION`), and a separate destination at
`https://www.greatartclassics.org/api/stripe-webhook`. Do not overwrite MyTrace
configuration. Confirm with the owner before provisioning or applying variables.
The Stripe webhook signing secret for the new destination must be set privately
in Vercel, and the final routing and webhook signature must be verified before
launch. Old untagged orders require reconciliation rather than automatic replay.


## Sales tax preparation (disabled until verified)

The owner operates from North Carolina and incorporated in Delaware. Confirm
actual state registration with the responsible tax agency or accountant before
collecting. Stripe Tax head office is pending and no registrations were found.
Do not add registrations for states where the business is not already registered.
Do not change the shared account-wide automatic-tax defaults or MyTrace checkout.

Set `STRIPE_GAC_TAX_ENABLED=true` only after the owner's registrations,
approved product classifications, and sandbox verification are complete.
Set `STRIPE_GAC_PRODUCT_TAX_CODES` to a JSON object mapping each exact shop
product name to its confirmed Stripe tax code. No guessed/default code is used.
Membership prices should use exclusive tax and appropriate confirmed product
tax codes. The flag enables automatic tax on new GAC subscriptions only. Print
checkout calculates tax on its discounted merchandise subtotal using the shipping
address, then attaches that calculation to its Stripe PaymentIntent. It fails
closed if a code or tax result is unavailable. Displayed payment total includes
the tax; no separate Stripe tax transaction should be created by the webhook.
Shipping charges are not yet quoted or tax-calculated; finish shipping setup
before launch. Tax calculations can incur Stripe fees; sandbox/mock tests only
until further approval. Do not enable the flag or deploy solely because tests pass.

Reference: https://docs.stripe.com/tax/payment-intent/simplified
