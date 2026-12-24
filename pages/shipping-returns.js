import LegalPage, { H } from '../components/LegalPage';

export default function ShippingReturns() {
  return (
    <LegalPage title="Shipping & Returns" description="Shipping, order cancellation and damaged-print information for Great Art Classics.">
      <H>Production and shipping</H>
      <p>Prints and gifts are made on demand by Printful. Delivery depends on the product and destination. Estimates are not guarantees. If you need a delivery estimate or are unsure about charges for your destination, please contact us before paying.</p>
      <H>Shipping addresses and international orders</H>
      <p>Check your shipping address before submitting an order. International duties, taxes and customs charges may apply.</p>
      <H>Damaged, defective or misprinted items</H>
      <p>Email us within 30 days of delivery with your order number and a photo of the issue. We will arrange a reprint or refund under our <a href="/terms">Terms of Service</a>.</p>
      <H>Cancellations and change of mind</H>
      <p>Orders can be cancelled only before production starts. Because each item is made to order, we cannot accept change-of-mind returns. This does not limit rights that cannot be waived under applicable law.</p>
      <p>For help with an order, visit <a href="/contact">Contact</a>.</p>
    </LegalPage>
  );
}
