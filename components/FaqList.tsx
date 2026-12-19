export default function FaqList({ faqs }: { faqs: { q: string; a: string }[] }) {
  return (
    <div className="space-y-4">
      {faqs.map((faq) => (
        <div key={faq.q} className="card-dark">
          <h3 className="text-white font-semibold mb-2">{faq.q}</h3>
          <p className="text-gray-400 text-sm leading-relaxed">{faq.a}</p>
        </div>
      ))}
    </div>
  );
}
