"use client";

import { useState } from "react";
import { CheckIcon } from "./icons";

export default function ContactForm() {
  const [submitted, setSubmitted] = useState(false);

  if (submitted) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-card border border-line bg-cream-dark p-10 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-leaf text-cream">
          <CheckIcon size={24} />
        </span>
        <h3 className="font-display text-2xl">Thank you!</h3>
        <p className="text-sm text-muted">
          We&apos;ve received your message and will get back to you within 1–2
          business days.
        </p>
      </div>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        // Placeholder: wire this to an email service / API route before launch.
        setSubmitted(true);
      }}
      className="space-y-4"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-sm font-medium">Name</span>
          <input
            required
            type="text"
            name="name"
            autoComplete="name"
            maxLength={100}
            className="mt-1.5 w-full rounded-lg border border-line bg-cream px-4 py-2.5 text-sm outline-none focus:border-primary"
          />
        </label>
        <label className="block">
          <span className="text-sm font-medium">Email</span>
          <input
            required
            type="email"
            name="email"
            autoComplete="email"
            maxLength={160}
            className="mt-1.5 w-full rounded-lg border border-line bg-cream px-4 py-2.5 text-sm outline-none focus:border-primary"
          />
        </label>
      </div>
      <label className="block">
        <span className="text-sm font-medium">Message</span>
        <textarea
          required
          name="message"
          rows={5}
          maxLength={2000}
          className="mt-1.5 w-full rounded-lg border border-line bg-cream px-4 py-2.5 text-sm outline-none focus:border-primary"
        />
      </label>
      <button
        type="submit"
        className="rounded-full bg-primary px-7 py-3 text-sm font-medium text-cream transition-colors hover:bg-primary-dark active:scale-95"
      >
        Send message
      </button>
    </form>
  );
}
