import { Hero, LandingShell, Navbar, HowItWorks, Features, FinalCta, Footer } from "@/components/landing";

export default function HomePage() {
  return (
    <LandingShell>
      <Navbar />
      <main>
        <Hero />
        <HowItWorks />
        <Features />
        <FinalCta />
      </main>
      <Footer />
    </LandingShell>
  );
}
