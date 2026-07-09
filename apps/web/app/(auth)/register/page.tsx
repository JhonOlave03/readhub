import type { Metadata } from "next"

import { AuthScreen } from "@/app/(auth)/AuthScreen"

export const metadata: Metadata = {
  title: "Regístrate — ReadHub",
}

export default function RegisterPage() {
  return <AuthScreen mode="register" />
}
