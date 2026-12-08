import LegalPage, { H } from '../components/LegalPage';

export default function Privacy() {
  return (
    <LegalPage title="Privacy Policy" updated="December 8, 2026">
      <p>This explains what Great Art Classics collects when you use greatartclassics.org and publicartcollections.net, and what we do with it. We do not sell your personal information.</p>

      <H>What we collect</H>
      <p><strong>Account:</strong> your name, email and a securely hashed password, or your Google profile if you sign in with Google. <strong>Orders:</strong> items, shipping name and address, and email for receipts. <strong>Payments:</strong> handled by Stripe; we receive confirmation and the last digits of a card, never the full number. <strong>Usage:</strong> pages viewed, searches and basic device information, collected through cookies and analytics. <strong>Messages:</strong> emails you send us, and details you give if you join a mailing list.</p>

      <H>How we use it</H>
      <p>To run your account, take payment, make and ship your order, send receipts and password-reset emails, provide customer support, prevent fraud, and improve the Site. With your permission or where allowed, we send updates and offers; every marketing email has an unsubscribe link.</p>

      <H>Who we share it with</H>
      <p>Only service providers who help us operate: Stripe (payments), Printful (printing and shipping, which receives your shipping details), Resend (email), Vercel and Neon (hosting and database), and analytics and advertising tools such as Meta. They may use data only to provide their services. We may also disclose information if the law requires it.</p>

      <H>Text messages (SMS)</H>
      <p>If you opt in at greatartclassics.org/sms, we use your mobile number to send recurring marketing texts. Message frequency varies; message and data rates may apply. Reply STOP to cancel or HELP for help. We do not sell or share mobile numbers or text-messaging consent with third parties or affiliates for their marketing purposes. Consent to texts is not a condition of any purchase.</p>

      <H>Cookies</H>
      <p>We use cookies to keep you signed in, remember your cart and measure traffic. You can block cookies in your browser, but sign-in and checkout may not work without them.</p>

      <H>Your choices</H>
      <p>You can ask to see, correct or delete your personal information by emailing us, and you can unsubscribe from marketing at any time. We keep order records as long as needed for tax and legal reasons. Depending on where you live (for example California or the EU/UK), you may have additional rights, and we will honor valid requests.</p>

      <H>Security and children</H>
      <p>We use encryption in transit and hashed passwords, but no system is perfectly secure. The Site is not directed to children under 13, and we do not knowingly collect their information.</p>

      <H>Changes</H>
      <p>If we change this policy we will update the date above.</p>
    </LegalPage>
  );
}
