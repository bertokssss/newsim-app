"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Mail, ArrowRight, ShieldCheck } from "lucide-react";
import {  Button  } from '@newsim/ui';

export default function VerifyEmailClient() {
  const router = useRouter();
  const [cooldown, setCooldown] = useState(45);
  const [verifying, setVerifying] = useState(false);
  const [verified, setVerified] = useState(false);

  // Mock cooldown timer
  useEffect(() => {
    if (cooldown > 0) {
      const timer = setTimeout(() => setCooldown(c => c - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [cooldown]);

  const handleResend = () => {
    if (cooldown === 0) {
      setCooldown(45);
      // Logic to trigger backend resend...
    }
  };

  const handleSimulateVerify = () => {
    setVerifying(true);
    setTimeout(() => {
      setVerifying(false);
      setVerified(true);
    }, 1500);
  };

  const handleContinue = () => {
    router.push("/dashboard");
  };

  return (
    <div className="min-h-screen w-full bg-[#07111C] flex items-center justify-center p-4 relative overflow-hidden">
      
      {/* Background Decor */}
      <div className="absolute inset-0 z-0 bg-[radial-gradient(ellipse_at_top,_rgba(31,95,139,0.32)_0%,_transparent_55%)]" />
      <div className="absolute inset-0 z-0 bg-[radial-gradient(ellipse_at_bottom_right,_rgba(216,196,165,0.08)_0%,_transparent_55%)]" />

      <motion.div 
        initial={{ opacity: 1, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.6, ease: "easeOut" }}
        className="w-full max-w-md bg-white rounded-card overflow-hidden shadow-2xl border border-[#D8C4A5]/30 relative z-10 p-6 sm:p-10 text-center"
      >
        {!verified ? (
          <>
            <div className="w-16 h-16 bg-[#1F5F8B]/10 border border-[#1F5F8B]/20 rounded-icon flex items-center justify-center mx-auto mb-6 text-[#1F5F8B]">
              <Mail className="w-8 h-8" />
            </div>

            <h1 className="text-2xl font-bold text-[#07111C] mb-3 font-sora">Verify Your Email</h1>
            <p className="text-[#4A5568] mb-8 leading-relaxed text-sm">
              We've sent a verification link to your email address.
              <br />
              <strong className="text-[#07111C] font-semibold mt-2 block">j••••••@gmail.com</strong>
            </p>

            <div className="space-y-4">
              <Button 
                onClick={handleSimulateVerify}
                className="w-full h-12 bg-[#07111C] hover:bg-[#1F5F8B] text-white font-semibold border border-[#D8C4A5]/30"
                isLoading={verifying}
              >
                {verifying ? "Verifying..." : "Open Email App"}
              </Button>
              
              <Button 
                variant="secondary"
                onClick={handleResend}
                disabled={cooldown > 0}
                className="w-full h-12 border border-slate-200 text-[#07111C]"
              >
                {cooldown > 0 ? `Resend available in 00:${cooldown.toString().padStart(2, '0')}` : "Resend Verification Email"}
              </Button>
            </div>

            <div className="mt-8 pt-6 border-t border-slate-200">
              <Link href="/login" className="text-sm text-[#1F5F8B] font-semibold hover:text-[#07111C] hover:underline transition-colors">
                Change Email Address
              </Link>
            </div>
          </>
        ) : (
          <motion.div
            initial={{ opacity: 1, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
          >
            <div className="w-20 h-20 bg-[#1F5F8B]/10 border border-[#1F5F8B]/20 rounded-icon flex items-center justify-center mx-auto mb-6 text-[#1F5F8B]">
              <ShieldCheck className="w-10 h-10" />
            </div>

            <h1 className="text-2xl font-extrabold text-slate-900 dark:text-[#F8FAFC] mb-3 font-heading">Email Verified</h1>
            <p className="text-slate-600 dark:text-[#CBD5E1] mb-10 leading-relaxed">
              Your NEWSIM trainee account is ready.
            </p>

            <Button 
              onClick={handleContinue}
              className="w-full h-12 flex items-center justify-center gap-2 bg-sky-600 hover:bg-sky-700 hover:opacity-95 text-white font-bold"
            >
              Continue to Trainee Portal
              <ArrowRight className="w-4 h-4" />
            </Button>
          </motion.div>
        )}
      </motion.div>
    </div>
  );
}
