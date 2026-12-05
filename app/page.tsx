"use client";

import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import { Swords, ChevronRight, Star, Zap, Shield } from "lucide-react";

const FLOATING_PARTICLES = Array.from({ length: 30 }, (_, i) => ({
  id: i,
  x: Math.random() * 100,
  y: Math.random() * 100,
  size: Math.random() * 3 + 1,
  duration: Math.random() * 6 + 4,
  delay: Math.random() * 4,
}));

export default function LandingPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setReady(true);
  }, []);

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#03010a] font-sans">
      {/* ── Background Image ── */}
      <div
        className="absolute inset-0 z-0 bg-center bg-cover bg-no-repeat"
        style={{ backgroundImage: "url('/images/landing-bg.jpg')" }}
      />

      {/* ── Dark overlays for depth ── */}
      <div className="absolute inset-0 z-[1] bg-gradient-to-t from-[#03010a]/80 via-transparent to-transparent" />

      {/* ── Floating particles ── */}
      <div className="absolute inset-0 z-[2] pointer-events-none overflow-hidden">
        {FLOATING_PARTICLES.map((p) => (
          <motion.div
            key={p.id}
            className="absolute rounded-full bg-purple-400/40"
            style={{
              left: `${p.x}%`,
              top: `${p.y}%`,
              width: p.size,
              height: p.size,
            }}
            animate={{
              y: [0, -40, 0],
              opacity: [0.2, 0.8, 0.2],
            }}
            transition={{
              duration: p.duration,
              delay: p.delay,
              repeat: Infinity,
              ease: "easeInOut",
            }}
          />
        ))}
      </div>

      {/* ── Main Content ── */}
      <div className="relative z-[10] flex flex-col items-center justify-center min-h-screen px-6 text-center">

        {/* Top badge */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2, duration: 0.6 }}
          className="flex items-center gap-2 mb-8 px-4 py-1.5 rounded-full border border-purple-500/40 bg-purple-500/10 backdrop-blur-sm"
        >
          <Star className="w-3.5 h-3.5 text-yellow-400 fill-yellow-400" />
          <span className="text-xs font-semibold text-purple-200 tracking-widest uppercase">
            Anime Card Battle
          </span>
          <Star className="w-3.5 h-3.5 text-yellow-400 fill-yellow-400" />
        </motion.div>

        {/* Title */}
        <motion.div
          initial={{ opacity: 0, scale: 0.85 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.35, duration: 0.8, ease: "easeOut" }}
        >
          <h1
            className="text-6xl md:text-8xl lg:text-9xl font-black uppercase leading-none tracking-tight"
            style={{
              background: "linear-gradient(135deg, #ffffff 0%, #c084fc 40%, #818cf8 70%, #38bdf8 100%)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              backgroundClip: "text",
              textShadow: "none",
              filter: "drop-shadow(0 0 40px rgba(192, 132, 252, 0.4))",
            }}
          >
            Anime
          </h1>
          <h1
            className="text-6xl md:text-8xl lg:text-9xl font-black uppercase leading-none tracking-tight -mt-2 md:-mt-4"
            style={{
              background: "linear-gradient(135deg, #38bdf8 0%, #818cf8 40%, #c084fc 70%, #f472b6 100%)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              backgroundClip: "text",
              filter: "drop-shadow(0 0 40px rgba(129, 140, 248, 0.5))",
            }}
          >
            Clash
          </h1>
        </motion.div>

        {/* Divider accent */}
        <motion.div
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ delay: 0.7, duration: 0.8, ease: "easeOut" }}
          className="w-40 h-0.5 my-6 rounded-full"
          style={{
            background: "linear-gradient(90deg, transparent, #c084fc, #818cf8, transparent)",
          }}
        />

        {/* Tagline */}
        <motion.p
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.85, duration: 0.6 }}
          className="text-white/60 text-base md:text-lg max-w-md leading-relaxed mb-10"
        >
          Build your deck. Summon your legends.<br />
          <span className="text-purple-300/80">Dominate the Multiverse Arena.</span>
        </motion.p>

        {/* Feature pills */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.0, duration: 0.6 }}
          className="flex items-center gap-3 mb-12 flex-wrap justify-center"
        >
          {[
            { icon: <Swords className="w-3.5 h-3.5" />, label: "1v1 Battles" },
            { icon: <Zap className="w-3.5 h-3.5" />, label: "Real-time" },
            { icon: <Shield className="w-3.5 h-3.5" />, label: "Unique Abilities" },
          ].map(({ icon, label }) => (
            <div
              key={label}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium text-white/70 border border-white/10 bg-white/5 backdrop-blur-sm"
            >
              <span className="text-purple-400">{icon}</span>
              {label}
            </div>
          ))}
        </motion.div>

        {/* CTA Button */}
        <motion.button
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 1.1, duration: 0.6 }}
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.97 }}
          onClick={() => router.push("/create-room-page")}
          className="relative group flex items-center gap-3 px-10 py-5 rounded-2xl text-lg font-bold text-white overflow-hidden"
          style={{
            background: "linear-gradient(135deg, #7c3aed, #6366f1, #2563eb)",
            boxShadow: "0 0 40px rgba(124, 58, 237, 0.5), 0 0 80px rgba(99, 102, 241, 0.2)",
          }}
        >
          {/* Shine sweep */}
          <span className="absolute inset-0 translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700 bg-gradient-to-r from-transparent via-white/20 to-transparent skew-x-12" />

          <Swords className="w-5 h-5" />
          <span className="tracking-wide">Play Game</span>
          <ChevronRight className="w-5 h-5 group-hover:translate-x-1 transition-transform duration-200" />
        </motion.button>

        {/* Sub-action: View how to play */}
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.4, duration: 0.6 }}
          className="mt-6 text-xs text-white/30 tracking-wide"
        >
          No account needed · Jump straight into battle
        </motion.p>
      </div>

      {/* ── Bottom gradient fade ── */}
      <div className="absolute bottom-0 left-0 right-0 h-24 z-[5] bg-gradient-to-t from-[#03010a] to-transparent pointer-events-none" />

      {/* ── Corner logo ── */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 1.6 }}
        className="absolute top-6 left-8 z-[10] flex items-center gap-2"
      >
        <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: "linear-gradient(135deg, #7c3aed, #6366f1)" }}>
          <Swords className="w-4 h-4 text-white" />
        </div>
        <span className="text-white/60 text-sm font-semibold tracking-widest uppercase">Anime Clash</span>
      </motion.div>
    </div>
  );
}
