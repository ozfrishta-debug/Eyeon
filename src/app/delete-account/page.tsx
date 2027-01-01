import type { Metadata } from "next";
import Link from "next/link";
import { CONTACT_EMAIL, PRIVACY_OPERATOR } from "@/lib/config";
import DeleteDataControl from "@/components/DeleteDataControl";

export const metadata: Metadata = {
  title: "מחיקת נתונים — PeekSpot",
  description: "איך למחוק את נתוני PeekSpot",
};

export default function DeleteAccountPage() {
  return (
    <main className="privacy-page">
      <p className="privacy-back"><Link href="/">חזרה ל-PeekSpot</Link></p>
      <article lang="he" dir="rtl">
        <h1>מחיקת נתונים</h1>
        <p>המפעיל: {PRIVACY_OPERATOR}, ישראל.</p>
        <p>
          PeekSpot יוצר פרופיל אנונימי בלי אימייל או סיסמה. אפשר למחוק את הפרופיל ואת המידע שמשויך אליו מתוך האפליקציה.
        </p>
        <h2>איך מוחקים באפליקציה</h2>
        <ol>
          <li>פתחו את PeekSpot באותו דפדפן או באפליקציה שבה נוצר הפרופיל.</li>
          <li>עברו לרשימת הבקשות.</li>
          <li>לחצו על <strong>מחק את הנתונים שלי</strong>.</li>
          <li>אשרו את המחיקה בחלון האישור.</li>
        </ol>
        <p>
          אחרי האישור נמחקים מהשרת הפרופיל, ההפעלות, הבקשות של הפרופיל, ההעלאות והקבצים שלהן, חוות הדעת ורישומי הארנק.
          העוגייה והאחסון במכשיר מתנקים, והאפליקציה מתחילה מחדש עם פרופיל חדש. המחיקה מיידית ואי אפשר לבטל אותה.
        </p>
        <DeleteDataControl />
        <h2>אם אין גישה לאפליקציה</h2>
        <p>
          כתבו אל <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> וציינו את שם התצוגה שמופיע באפליקציה.
          נמחק את המידע שמשויך לבקשה, אלא אם חובה לשמור אותו לפי דין.
        </p>
        <p><Link href="/privacy">מדיניות פרטיות</Link></p>
      </article>

      <article lang="en" dir="ltr">
        <h1>Delete your data</h1>
        <p>Operator: {PRIVACY_OPERATOR}, Israel.</p>
        <p>
          PeekSpot creates an anonymous profile with no email or password. You can delete that profile and the data tied to it from the app.
        </p>
        <h2>How to delete in the app</h2>
        <ol>
          <li>Open PeekSpot in the same browser or installed app that created the profile.</li>
          <li>Open the requests list.</li>
          <li>Tap <strong>Delete my data</strong> (<span lang="he">מחק את הנתונים שלי</span>).</li>
          <li>Confirm the deletion in the dialog.</li>
        </ol>
        <p>
          After confirmation, the server deletes the profile, sessions, that profile’s requests, uploads and their files, reviews, and ledger rows.
          The cookie and on-device storage are cleared, and the app starts again with a new profile. Deletion is immediate and cannot be undone.
        </p>
        <h2>If you cannot open the app</h2>
        <p>
          Email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> and include the display name shown in the app.
          We will delete the data tied to that request unless the law requires us to keep it.
        </p>
        <p><Link href="/privacy">Privacy policy</Link></p>
      </article>
    </main>
  );
}
