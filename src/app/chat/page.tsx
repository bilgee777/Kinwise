import type { Metadata } from "next";
import { ChatApp } from "@/components/chat/chat-app";
import { chatMode } from "@/lib/chat/server";

export const metadata: Metadata = { title: "Chat", robots: { index: false } };

/**
 * The companion chat. The conversation and the companion profile live in the
 * browser; replies come from /api/chat (OpenAI, or labeled demo mode).
 */
export default function ChatPage() {
  return <ChatApp mode={chatMode()} />;
}
