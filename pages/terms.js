import LegalPage, { H } from '../components/LegalPage';

export default function Terms() {
  return (
    <LegalPage title="Terms of Service" updated="December 24, 2026">
      <p>These terms cover your use of greatartclassics.org (the &ldquo;Site&rdquo;), run by Great Art Classics (&ldquo;we&rdquo;). By using the Site or placing an order you agree to them.</p>

      <H>The artwork</H>
      <p>The works shown are public-domain or openly licensed images from museum collections. We link to each museum&apos;s source. Browsing and screen-quality downloads are free. A museum&apos;s own terms may apply to its images, so check the source if you plan to reuse an image commercially.</p>

      <H>Accounts</H>
      <p>You need an account to order. Keep your password private and give accurate information. You are responsible for activity on your account. We may close accounts used for fraud or abuse.</p>

      <H>Orders, prices and payment</H>
      <p>Prices are in US dollars and shown before you pay. Payments are processed by Stripe; we never see or store your card number. An order is accepted when payment succeeds. We may cancel and refund an order if there is a pricing error or we cannot fulfill it.</p>

      <H>Production and shipping</H>
      <p>Prints and gifts are made on demand and shipped by our print partner, Printful. Production and delivery times shown at checkout are estimates, not guarantees. You are responsible for entering a correct shipping address. Duties, taxes and customs charges for international orders may apply and are the buyer&apos;s responsibility.</p>

      <H>Returns and refunds</H>
      <p>Because each item is made to order, we cannot accept returns for change of mind. If your item arrives damaged, defective or misprinted, email us within 30 days of delivery with your order number and a photo, and we will reprint or refund it. Orders can be cancelled only before production begins.</p>

      <H>Monthly giving and member discounts</H>
      <p>Monthly membership plans (Explorer $9.99, Collector $19.99, Patron $49.99 per month) are subscriptions billed monthly through Stripe until you cancel. Cancel any time from your account billing portal; cancellation takes effect at the end of the paid period and past payments are not refunded. Any signed-in customer can order without a paid membership. Active Collector members save 10% and Patron members save 20% on eligible orders; Explorer does not include an order discount. Discounts have no cash value, may not be combined with other offers, and may change for future billing periods with notice.</p>
      <p>We set aside 35% of each plan fee for arts education programs for children in Asheville and Buncombe County, North Carolina. Great Art Classics is not currently a registered charity, so plan payments are <strong>not tax-deductible</strong> charitable donations. We are working with local schools and arts organizations to deliver these funds, and we will report on what has been given.</p>

      <H>Text message program</H>
      <p>By opting in at greatartclassics.org/sms you agree to receive recurring automated marketing texts from Great Art Classics, such as offers, new collections and gift deadlines. Consent is not a condition of purchase. Message frequency varies. Message and data rates may apply. Reply STOP at any time to unsubscribe, or HELP for help, or email hello@greatartclassics.org. Carriers are not liable for delayed or undelivered messages. See our Privacy Policy for how we handle your information.</p>

      <H>Acceptable use</H>
      <p>Do not misuse the Site: no scraping at a volume that harms service, no attempts to break security, no unlawful use, and no uploading content you do not have the right to use.</p>

      <H>Disclaimers and liability</H>
      <p>The Site is provided &ldquo;as is.&rdquo; Colors on screen and in print can differ slightly. To the extent the law allows, our liability for any claim is limited to the amount you paid for the order or plan in question, and we are not liable for indirect or consequential losses. Nothing here limits rights you have under consumer law that cannot be waived.</p>

      <H>Changes</H>
      <p>We may update these terms. The date above shows the latest version, and continued use means you accept the update.</p>

      <H>Governing law</H>
      <p>These terms are governed by the laws of the State of North Carolina, USA.</p>
    </LegalPage>
  );
}
