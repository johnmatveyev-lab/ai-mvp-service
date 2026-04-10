'use client';

import { useState } from 'react';
import { Check, AlertCircle, Clock, Zap } from 'lucide-react';
import { motion } from 'framer-motion';

export default function Home() {
  const [activeTab, setActiveTab] = useState('basic');

  const faqItems = [
    { q: 'What if I need changes after delivery?', a: 'All packages include revisions during the build week, plus 1-2 weeks of free support for post-launch fixes.' },
    { q: 'Do I own the code?', a: 'Yes, you receive full ownership of all source code and can deploy it yourself or host it anywhere.' },
    { q: 'What tech stack do you use?', a: 'Next.js 14, React, TypeScript, Tailwind CSS, Supabase, and Claude API for AI integrations.' },
    { q: 'Can you integrate with my existing system?', a: 'Yes, I integrate with most APIs and platforms. We discuss your specific needs during the discovery call.' },
    { q: 'What if my idea is too complex?', a: 'We scope it properly during discovery. If it exceeds 7 days, we break it into phases or adjust the timeline.' },
    { q: 'How do you handle payments?', a: 'Full transparency - costs are quoted upfront. No surprises. You can pay via invoice or credit card.' },
  ];

  const pricingTiers = [
    {
      name: 'BASIC',
      price: 5000,
      description: 'Perfect for simple ideas',
      features: ['Single-feature MVP', 'Basic UI/UX', '3 revisions', '7-day delivery', '1 week support'],
    },
    {
      name: 'STANDARD',
      price: 10000,
      description: 'Most popular choice',
      features: ['Multi-feature product', 'Custom design', '5 revisions', 'AI integrations', '7-day delivery', '2 weeks support'],
      popular: true,
    },
    {
      name: 'PREMIUM',
      price: 15000,
      description: 'Complex platforms',
      features: ['Complex architecture', 'Premium design', 'Unlimited revisions', 'Advanced AI features', 'Priority delivery', '30 days support'],
    },
  ];

  return (
    <>
      {/* Header */}
      <header className="sticky top-0 z-50 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-6xl mx-auto px-4 py-4 flex justify-between items-center">
          <div className="text-xl font-bold">AI MVP in 1 Week</div>
          <a href="#contact" className="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded font-semibold transition-colors">
            Book Call
          </a>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="min-h-screen flex items-center bg-gradient-to-b from-slate-900 to-slate-800 text-white">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-20 text-center">
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
              <h1 className="text-5xl md:text-7xl font-bold mb-6 leading-tight">
                Ship Your AI Product <span className="text-blue-400">in 1 Week</span>
              </h1>
              <p className="text-xl text-slate-300 mb-8 max-w-2xl mx-auto">
                Production-ready MVPs using AI agents. Fast, affordable, no BS. Built with Next.js and Claude API.
              </p>
              <div className="flex flex-col sm:flex-row gap-4 justify-center">
                <a href="#contact" className="px-8 py-4 bg-blue-500 hover:bg-blue-600 rounded font-bold text-lg transition-colors">
                  Book Discovery Call
                </a>
                <a href="#how-it-works" className="px-8 py-4 border-2 border-white hover:bg-white/10 rounded font-bold text-lg transition-colors">
                  See How It Works
                </a>
              </div>
            </motion.div>
          </div>
        </section>

        {/* Problems */}
        <section className="py-20 bg-white dark:bg-slate-900">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <h2 className="text-4xl font-bold text-center mb-16">The Problem</h2>
            <div className="grid md:grid-cols-3 gap-8">
              {[
                { icon: AlertCircle, title: 'Too Expensive', text: 'Agencies charge $50k+ and take 3+ months' },
                { icon: Clock, title: 'Too Slow', text: 'Freelancers are unreliable and hit-or-miss' },
                { icon: Zap, title: 'Too Hard', text: 'You can\'t build it yourself (yet)' },
              ].map((item, i) => (
                <motion.div key={i} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} className="p-8 bg-slate-50 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 text-center">
                  <item.icon className="w-12 h-12 mx-auto mb-4 text-blue-500" />
                  <h3 className="text-xl font-bold mb-2">{item.title}</h3>
                  <p className="text-slate-600 dark:text-slate-400">{item.text}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="py-20 bg-slate-50 dark:bg-slate-800">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <h2 className="text-4xl font-bold text-center mb-16">How It Works</h2>
            <div className="grid md:grid-cols-4 gap-6">
              {[
                { step: '1', title: 'Discovery Call', desc: '15 minutes to understand your idea' },
                { step: '2', title: 'Requirements & Design', desc: 'Day 1-2: Planning and specifications' },
                { step: '3', title: 'AI-Powered Build', desc: 'Day 3-6: Development and integration' },
                { step: '4', title: 'Deploy & Handoff', desc: 'Day 7: Live in production' },
              ].map((item, i) => (
                <motion.div key={i} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.1 }} className="p-6 bg-white dark:bg-slate-900 rounded border border-slate-200 dark:border-slate-700">
                  <div className="text-3xl font-bold text-blue-500 mb-2">{item.step}</div>
                  <h3 className="font-bold mb-2">{item.title}</h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400">{item.desc}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* Deliverables */}
        <section className="py-20 bg-white dark:bg-slate-900">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
            <h2 className="text-4xl font-bold text-center mb-16">What You Get</h2>
            <div className="grid md:grid-cols-2 gap-8">
              {[
                'Full-stack web application (Next.js)',
                'Database & backend setup (Supabase)',
                'Authentication system',
                'Responsive design (mobile, tablet, desktop)',
                'Deployed to production',
                'Source code ownership',
                '1 week of support included',
                'Complete documentation',
              ].map((item, i) => (
                <motion.div key={i} initial={{ opacity: 0, x: -20 }} whileInView={{ opacity: 1, x: 0 }} className="flex items-start gap-3">
                  <Check className="w-6 h-6 text-green-500 flex-shrink-0 mt-1" />
                  <span className="text-lg">{item}</span>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section className="py-20 bg-slate-50 dark:bg-slate-800">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <h2 className="text-4xl font-bold text-center mb-16">Simple Pricing</h2>
            <div className="grid md:grid-cols-3 gap-8">
              {pricingTiers.map((tier, i) => (
                <motion.div key={i} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.1 }} className={`rounded-lg p-8 border-2 transition-all ${tier.popular ? 'border-blue-500 bg-blue-50 dark:bg-blue-950 scale-105' : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'}`}>
                  {tier.popular && <div className="text-blue-500 font-bold mb-2 text-center">MOST POPULAR</div>}
                  <h3 className="text-2xl font-bold mb-2">{tier.name}</h3>
                  <p className="text-slate-600 dark:text-slate-400 mb-4">{tier.description}</p>
                  <div className="text-4xl font-bold mb-6">${tier.price.toLocaleString()}</div>
                  <ul className="space-y-3 mb-8">
                    {tier.features.map((feature, j) => (
                      <li key={j} className="flex items-start gap-2">
                        <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
                        <span className="text-sm">{feature}</span>
                      </li>
                    ))}
                  </ul>
                  <a href="#contact" className={`w-full block text-center py-3 rounded font-bold transition-colors ${tier.popular ? 'bg-blue-500 hover:bg-blue-600 text-white' : 'border border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800'}`}>
                    Get Started
                  </a>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* Case Study */}
        <section className="py-20 bg-white dark:bg-slate-900">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
            <h2 className="text-4xl font-bold text-center mb-16">Built With This Process</h2>
            <div className="bg-slate-50 dark:bg-slate-800 rounded-lg p-8 border border-slate-200 dark:border-slate-700">
              <h3 className="text-2xl font-bold mb-2">AI Boardroom</h3>
              <p className="text-slate-600 dark:text-slate-400 mb-4">
                A production-grade multi-agent platform built using the methodologies above. Featuring 8+ specialized AI agents orchestrating complex workflows with human oversight.
              </p>
              <div className="grid grid-cols-3 gap-4 my-6">
                <div className="text-center">
                  <div className="text-2xl font-bold text-blue-500">30 days</div>
                  <div className="text-sm text-slate-600 dark:text-slate-400">Total build time</div>
                </div>
                <div className="text-center">
                  <div className="text-2xl font-bold text-blue-500">8+</div>
                  <div className="text-sm text-slate-600 dark:text-slate-400">AI agents</div>
                </div>
                <div className="text-center">
                  <div className="text-2xl font-bold text-blue-500">Live</div>
                  <div className="text-sm text-slate-600 dark:text-slate-400">In production</div>
                </div>
              </div>
              <a href="https://ai-boardroom-nine.vercel.app/" target="_blank" rel="noopener noreferrer" className="text-blue-500 hover:text-blue-600 font-bold">
                View Live Demo →
              </a>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="py-20 bg-slate-50 dark:bg-slate-800">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
            <h2 className="text-4xl font-bold text-center mb-16">FAQ</h2>
            <div className="space-y-4">
              {faqItems.map((item, i) => (
                <motion.details key={i} initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} className="group bg-white dark:bg-slate-900 rounded p-6 border border-slate-200 dark:border-slate-700">
                  <summary className="cursor-pointer font-bold flex justify-between items-center">
                    {item.q}
                    <span className="group-open:rotate-180 transition-transform">▼</span>
                  </summary>
                  <p className="mt-4 text-slate-600 dark:text-slate-400">{item.a}</p>
                </motion.details>
              ))}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section id="contact" className="py-20 bg-gradient-to-r from-blue-500 to-cyan-500 text-white">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
            <h2 className="text-4xl font-bold mb-8">Ready to launch your idea?</h2>
            <p className="text-xl mb-8 opacity-90">
              Let's have a quick 15-minute conversation to see if we're a good fit.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <a href="#" className="px-8 py-4 bg-white text-blue-500 hover:bg-slate-100 rounded font-bold text-lg transition-colors">
                [Calendar Link Coming Soon]
              </a>
              <a href="mailto:[your-email@example.com]" className="px-8 py-4 border-2 border-white hover:bg-white/10 rounded font-bold text-lg transition-colors">
                Email Me
              </a>
            </div>
          </div>
        </section>
      </main>
    </>
  );
}
