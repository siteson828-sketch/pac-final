import LegalPage, { H } from '../components/LegalPage';

export default function Contact() {
  return (
    <LegalPage title="Contact Great Art Classics" description="Contact Great Art Classics for print, order, membership and artwork questions.">
      <p>Need help with a print, order, account or membership? Email <a href="mailto:hello@greatartclassics.org">hello@greatartclassics.org</a>.</p>
      <H>Order questions</H>
      <p>Include your order number if you have one, and describe the issue. For a damaged or misprinted item, include a photo. Never send payment card information or passwords by email.</p>
      <H>Membership questions</H>
      <p>Visit <a href="/pricing">membership and pricing</a> for plan information or <a href="/sign-in">sign in</a> to manage your account.</p>
      <H>Useful links</H>
      <p><a href="/prints">How prints work</a> · <a href="/shipping-returns">Shipping & returns</a> · <a href="/mission">Our mission</a></p>
    </LegalPage>
  );
}
