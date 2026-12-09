import LegalPage, { H } from '../components/LegalPage';
import { NC_COUNTIES } from '../lib/ncCounties';

export default function Mission() {
  return (
    <LegalPage title="Our Mission" updated="December 9, 2026">
      <p>In September 2024, Hurricane Helene tore through western North Carolina and beyond. Families lost homes and livelihoods, and schools and the children in them are still recovering. Kids need teachers, and teachers need the support to keep the classroom going.</p>
      <p>Great Art Classics exists to help those kids and families recover, and to build a brighter future for them through art education.</p>

      <H>The {NC_COUNTIES.length} counties we are working to reach</H>
      <p>{NC_COUNTIES.length} North Carolina counties are seeking Helene recovery aid. Our goal is to reach the schools in every one of them: {NC_COUNTIES.join(', ')}.</p>
      <p>Buncombe County and Asheville are where we start, and we are building partnerships with schools and arts organizations across the other counties on this list.</p>

      <H>Statement of use and knowledge</H>
      <p><strong>What we do.</strong> We sell museum-quality prints and gifts of public-domain artwork, and we offer monthly giving plans. We set aside 35% of every monthly plan fee for arts education for children in these counties, and we plan to put it toward school programs, art supplies and support for teachers.</p>
      <p><strong>What we know and what we do not.</strong> We are a new organization. We are not yet a registered charity, so plan payments are not tax-deductible, and we are still forming partnerships with schools. We have not promised any school a specific amount. We will say plainly what we have given, to whom, and when, as it happens.</p>
      <p><strong>Where the money goes.</strong> Set-aside funds are kept for this purpose and delivered directly to schools and school programs, not spent on our own operations.</p>

      <H>Art for everyone</H>
      <p>Museums around the world hold millions of public-domain works. Our goal is to gather full-resolution images of 99% of the public works available online and publish them, so everyone can have access to them. Browsing and screen-quality downloads are free. Prints and gifts are made on demand, and what you buy supports the same mission.</p>

      <H>Join us</H>
      <p><a href="/pricing" style={{ color: '#D4B04A' }}>Give monthly</a> to help kids and teachers in these counties and save on every print, or <a href="/viewer" style={{ color: '#D4B04A' }}>start exploring the art</a>.</p>
    </LegalPage>
  );
}
