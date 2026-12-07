import { Instrument_Serif, Manrope } from "next/font/google";

/**
 * Landing typography (loaded here so the root layout is untouched).
 *  - Instrument Serif : editorial display face for the logo, headlines and statements (upright only)
 *  - Manrope          : refined geometric sans for navigation, body copy and buttons
 */
export const serifFont = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  variable: "--rf-font-serif",
  display: "swap",
});

export const sansFont = Manrope({
  subsets: ["latin"],
  variable: "--rf-font-sans",
  display: "swap",
});

export const landingFontClassName = [serifFont.variable, sansFont.variable].join(" ");
