import type { Metadata } from "next"

import { AuthScreen } from "@/app/(auth)/AuthScreen"

export const metadata: Metadata = {
  title: "Iniciar sesión — ReadHub",
}

export default function LoginPage() {
  return <AuthScreen mode="login" />
}
