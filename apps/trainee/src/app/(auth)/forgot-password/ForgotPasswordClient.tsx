"use client";

import React, { useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { KeyRound, ArrowLeft, ShieldCheck, ExternalLink } from "lucide-react";
import { AppInput, Button, HoneypotField } from '@newsim/ui';

export default function ForgotPasswordClient() {
  const [email, setEmail] = useState("");
  const [hpWebsite, setHpWebsite] = useState("");
  const [status, setStatus] = useState<"IDLE" | "LOADING" | "SUCCESS">("IDLE");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || status === "LOADING") return;

    setError(null);
    setStatus("LOADING");
    
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, _hp_website: hpWebsite }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to send reset link.");
        setStatus("IDLE");
        return;
      }

      setStatus("SUCCESS");
    } catch {
      setError("Unable to process password reset. Please try again.");
      setStatus("IDLE");
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#07111C] flex items-center justify-center p-4 relative overflow-hidden">
      <div className="absolute inset-0 z-0 bg-[radial-gradient(ellipse_at_top,_rgba(31,95,139,0.32)_0%,_transparent_60%)]" />
      <div className="absolute inset-0 z-0 bg-[radial-gradient(ellipse_at_bottom_right,_rgba(216,196,165,0.08)_0%,_transparent_55%)]" />

      <motion.div 
        initial={{ opacity: 1, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.6, ease: "easeOut" }}
        className="w-full max-w-md bg-white rounded-card overflow-hidden shadow-2xl border border-[#D8C4A5]/30 relative z-10 p-6 sm:p-10 text-center"
      >
        <AnimatePresence mode="wait">
          {status !== "SUCCESS" ? (
            <motion.div key="form" initial={{ opacity: 1 }} animate={{ opacity: 1 }} exit={{ opacity: 1, scale: 0.95 }}>
              <div className="w-14 h-14 bg-[#1F5F8B]/10 border border-[#1F5F8B]/20 rounded-icon flex items-center justify-center mx-auto mb-5 text-[#1F5F8B]">
                <KeyRound className="w-7 h-7" />
              </div>

              <h1 className="text-2xl font-bold text-[#07111C] mb-2 font-sora">Forgot Your Password?</h1>
              <p className="text-[#4A5568] text-sm mb-8 leading-relaxed">
                Enter the email address associated with your NEWSIM trainee account and we'll send you a password reset link.
              </p>

              {error && (
                <div className="bg-rose-500/10 border border-rose-500/20 text-rose-600 p-3 rounded-panel text-xs mb-4 text-center">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-6 text-left">
                <AppInput
                  label="Email Address"
                  type="email"
                  placeholder="trainee@newsim.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={status === "LOADING"}
                  required
                />
                
                <HoneypotField value={hpWebsite} onChange={setHpWebsite} />

                <Button 
                  type="submit" 
                  className="w-full h-12 bg-[#07111C] hover:bg-[#1F5F8B] text-white font-semibold border border-[#D8C4A5]/30"
                  isLoading={status === "LOADING"}
                  disabled={status === "LOADING"}
                >
                  {status === "LOADING" ? "Sending Link..." : "Send Reset Link"}
                </Button>
              </form>

              <div className="mt-8 pt-6 border-t border-slate-200">
                <Link href="/login" className="text-sm text-[#1F5F8B] font-semibold hover:text-[#07111C] hover:underline transition-colors flex items-center justify-center gap-2">
                  <ArrowLeft className="w-4 h-4" />
                  Return to Sign In
                </Link>
              </div>
            </motion.div>
          ) : (
            <motion.div key="success" initial={{ opacity: 1, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}>
              <div className="w-16 h-16 bg-[#1F5F8B]/10 border border-[#1F5F8B]/20 rounded-icon flex items-center justify-center mx-auto mb-6 text-[#1F5F8B]">
                <ShieldCheck className="w-9 h-9" />
              </div>

              <h1 className="text-2xl font-bold text-[#07111C] mb-3 font-sora">Check Your Email</h1>
              <p className="text-[#4A5568] mb-6 leading-relaxed text-sm">
                A password reset link has been dispatched to <strong className="text-[#07111C]">{email}</strong>. Please check your inbox and click the link to proceed with resetting your password.
              </p>

              <div className="mt-4 pt-6 border-t border-slate-200">
                <Link href="/login" className="text-sm text-[#1F5F8B] font-semibold hover:text-[#07111C] hover:underline transition-colors flex items-center justify-center gap-2">
                  <ArrowLeft className="w-4 h-4" />
                  Return to Sign In
                </Link>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
