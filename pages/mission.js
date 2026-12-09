import LegalPage, { H } from '../components/LegalPage';

export default function Mission() {
  return (
    <LegalPage title="Our Mission" updated="December 9, 2026">
      <p>In September 2024, Hurricane Helene tore through Buncombe County and the Asheville area. Families lost homes and livelihoods, and schools and the children in them are still recovering.</p>
      <p>Great Art Classics exists to help those kids and families recover, and to build a brighter future for them through art education.</p>

      <H>How it helps</H>
      <p>We set aside 35% of every monthly membership fee for arts education for children in Asheville and Buncombe County. We are building partnerships with local schools and arts organizations to deliver these funds directly. Great Art Classics is not yet a registered charity, so these payments are not tax-deductible, and we will report openly on what has been given.</p>

      <H>Art for everyone</H>
      <p>Museums around the world hold millions of public-domain works. Our goal is to gather full-resolution images of 99% of the public works available online and publish them, so everyone can have access to them. Browsing and screen-quality downloads are free. Prints and gifts are made on demand, and what you buy supports the same mission.</p>

      <H>Join us</H>
      <p><a href="/pricing" style={{ color: '#D4B04A' }}>Give monthly</a> to help Buncombe County kids and save on every print, or <a href="/viewer" style={{ color: '#D4B04A' }}>start exploring the art</a>.</p>
    </LegalPage>
  );
}
