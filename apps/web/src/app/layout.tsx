import './style.css';
export const metadata = {
  title: 'Krikbuzz Live',
  description: 'India vs Australia. Five overs per side.',
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
