import EyeOnApp from "@/components/EyeOnApp";
import { LocaleProvider } from "@/lib/locale";

export default function Home() {
  return (
    <LocaleProvider>
      <EyeOnApp />
    </LocaleProvider>
  );
}
