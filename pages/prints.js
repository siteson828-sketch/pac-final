import LegalPage, { H } from '../components/LegalPage';

export default function Prints() {
  return (
    <LegalPage title="How Prints Work" description="Learn how to choose and order art prints, canvas and gifts from Great Art Classics.">
      <p>Choose artwork from our museum collections and turn it into a made-to-order print or gift.</p>
      <H>1. Find your artwork</H>
      <p>Browse the <a href="/viewer">museum viewer</a> or search for an artist, subject or collection. Check the artwork page for its source and rights information.</p>
      <H>2. Choose a product</H>
      <p>Select a print, canvas, framed poster or another available product. Starting prices appear on the artwork page; the final product price depends on the selected option and quantity.</p>
      <H>3. Order with a free account</H>
      <p>Sign in or create an account to enter your shipping details and review the price before payment. A paid membership is optional. See <a href="/pricing">membership plans</a> for available discounts.</p>
      <H>4. Made for you</H>
      <p>Printful produces orders on demand. Colors and cropping may vary from the screen preview. Check our <a href="/shipping-returns">shipping and returns policy</a> before ordering.</p>
    </LegalPage>
  );
}
