import type { Metadata } from "next";
import Link from "next/link";
import {
  CONTACT_EMAIL,
  PRIVACY_EFFECTIVE_DATE,
  PRIVACY_EFFECTIVE_DATE_EN,
  PRIVACY_OPERATOR,
} from "@/lib/config";
import DeleteDataControl from "@/components/DeleteDataControl";

export const metadata: Metadata = {
  title: "מדיניות פרטיות — PeekSpot",
  description: "מדיניות הפרטיות של PeekSpot",
};

export default function PrivacyPage() {
  return (
    <main className="privacy-page">
      <p className="privacy-back"><Link href="/">חזרה ל-PeekSpot</Link></p>
      <article lang="he" dir="rtl">
        <h1>מדיניות פרטיות</h1>
        <p>תאריך תחילה: {PRIVACY_EFFECTIVE_DATE}</p>
        <p>המפעיל: {PRIVACY_OPERATOR}, ישראל.</p>
        <p>
          PeekSpot מאפשר לבקש צילום חי ממקום על המפה ולשלוח תמונה או סרטון לאותה בקשה.
          אין כרגע תשלומים באפליקציה, ואין מכירה של מידע אישי.
        </p>

        <h2>איזה מידע נאסף</h2>
        <ul>
          <li>
            <strong>חשבון אנונימי.</strong> אין הרשמה עם אימייל, סיסמה או רשת חברתית.
            בכניסה הראשונה נוצר פרופיל אוטומטי עם מזהה משתמש, שם תצוגה אקראי ויתרת ארנק פנימית.
            אפשר לשנות את שם התצוגה. היתרה שמורה במערכת, גם כשהארנק מוסתר והבקשות חינמיות.
          </li>
          <li>
            <strong>עוגיית הפעלה.</strong> נשמרת עוגייה בשם <code>livespot_sid</code> עם מזהה הפעלה,
            כדי לזהות את אותו פרופיל בדפדפן. העוגייה היא HttpOnly, ונשמרת עד שנה.
          </li>
          <li>
            <strong>מיקום.</strong> בקשה שומרת את נקודות המפה שנבחרו, שם המקום, כיוון המצלמה אם נבחר,
            ואת תיאור הבקשה. ״המיקום שלי״ מבקש הרשאת מיקום מהדפדפן ומשמש למרכוז המפה במכשיר.
            המיקום הזה לא נשמר בשרת, אלא אם ממנו נוצרת בקשה או נשלח צילום.
          </li>
          <li>
            <strong>מצלמה והעלאות.</strong> מי שממלא בקשה יכול לצלם במצלמה או להעלות תמונה או סרטון.
            תמונה נדחסת במכשיר לקובץ JPEG לפני ההעלאה, והקובץ נשמר בשרת. האפליקציה לא קוראת מיקום GPS מתוך קובץ התמונה.
            בשליחה עם GPS נשמר מיקום המכשיר בזמן השליחה, יחד עם זמן הצילום. אם המיקום במרחק של עד 25 ק״מ ממקום הבקשה, הצילום מסומן כמאומת ב-GPS.
            בשליחת מיקום דמו נשמרות נקודות מקום הבקשה עצמו, והצילום מסומן כמיקום דמו.
          </li>
          <li>
            <strong>חוות דעת על מסעדות ובתי מלון.</strong> אפשר לכתוב חוות דעת להיום על מסעדה או בית מלון מהמפה.
            נשמרים תמונה, דירוג בין 1 ל-5, טקסט קצר, ושם התצוגה. אם נשלח מיקום בזמן הכתיבה, נשמר מיקום מקורב כדי לסמן אם הכותב היה במקום, במרחק של עד כ-150 מטר.
            אפשר לדווח על חוות דעת. אחרי כמה דיווחים היא מוסתרת.
          </li>
          <li>
            <strong>אחסון במכשיר.</strong> נשמרים במכשיר העדפת סגנון המפה והאם באנר ההתקנה נסגר.
          </li>
        </ul>

        <h2>מי יכול לראות את המידע</h2>
        <p>
          בקשות פתוחות ומולאו, וחוות דעת מהיום, כולל שם התצוגה, המקום, התיאור, המדיה שהועלתה, נקודות הצילום ומיקום השליחה, מוצגות לכל מי שיכול לפתוח את האפליקציה.
          קובץ שהועלה זמין גם בכתובת הישירה שלו, בלי בדיקת התחברות. אין באפליקציה רשימת חברים או פרופיל ציבורי נפרד.
        </p>

        <h2>כמה זמן המידע נשמר</h2>
        <p>
          פרופילים, הפעלות, בקשות, העלאות, חוות דעת ורישומי ארנק נשמרים במסד הנתונים ואין כרגע מחיקה אוטומטית אחרי תפוגת בקשה.
          בקשה שפג תוקפה נשארת שמורה, גם אם אי אפשר למלא אותה יותר.
          אפשר למחוק את הנתונים מתוך האפליקציה, או לקרוא איך לעשות זאת בעמוד מחיקת הנתונים.
        </p>

        <h2>שירותים חיצוניים</h2>
        <ul>
          <li>אריחי מפה נטענים מ-OpenStreetMap, ואם הם לא זמינים מ-Esri ArcGIS. הבקשה לאריח כוללת את אזור המפה ואת כתובת ה-IP של הדפדפן.</li>
          <li>חיפוש מקום וזיהוי שם של נקודה נשלחים מהשרת אל Nominatim של OpenStreetMap, ואם צריך אל Photon של Komoot. נשלחים טקסט החיפוש או הקואורדינטות.</li>
          <li>רשימת מסעדות ובתי מלון לחיפוש ולמפה נשמרת בשרת מנתוני OpenStreetMap. © התורמים ל-OpenStreetMap, והנתונים זמינים לפי רישיון ODbL. אם המאגר עדיין לא נטען, האזור הגלוי נשלח אל Overpass או Nominatim.</li>
          <li>האפליקציה ומסד הנתונים מתארחים אצל ספק האחסון של האתר.</li>
        </ul>

        <h2>תשלומים</h2>
        <p>כרגע אין תשלומים, רכישות או סליקה. בקשות חדשות הן בחינם.</p>

        <h2>ילדים</h2>
        <p>PeekSpot לא מיועד לילדים מתחת לגיל 13, ואיננו אוספים ביודעין מידע מילדים מתחת לגיל 13.</p>

        <h2>מחיקת נתונים</h2>
        <p>
          באפליקציה, ברשימת הבקשות, יש אפשרות <strong>מחק את הנתונים שלי</strong>.
          אחרי אישור נמחקים מהשרת הפרופיל האנונימי, ההפעלות, הבקשות של הפרופיל, ההעלאות והקבצים שלהן, חוות הדעת ורישומי הארנק.
          ההפעלה והאחסון במכשיר מתנקים, והאפליקציה מתחילה מחדש עם פרופיל חדש.
        </p>
        <p>
          ההסבר המלא נמצא בעמוד <Link href="/delete-account">מחיקת נתונים</Link>.
        </p>
        <DeleteDataControl />
        <p>
          אם אין גישה לאפליקציה, אפשר גם לכתוב אל{" "}
          <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
          {" "}ולציין את שם התצוגה. נמחק את המידע שמשויך לבקשה, אלא אם חובה לשמור אותו לפי דין.
        </p>
      </article>

      <article lang="en" dir="ltr">
        <h1>Privacy policy</h1>
        <p>Effective date: {PRIVACY_EFFECTIVE_DATE_EN}</p>
        <p>Operator: {PRIVACY_OPERATOR}, Israel.</p>
        <p>
          PeekSpot lets people request a live photo or video from a place on the map, and lets someone nearby send that shot.
          The app does not take payments today, and it does not sell personal data.
        </p>

        <h2>What the app collects</h2>
        <ul>
          <li>
            <strong>Anonymous profile.</strong> There is no email, password, or social sign-in.
            The first visit creates a profile with a user id, a random display name, and an internal wallet balance.
            The display name can be changed. The balance stays stored even while the wallet is hidden and requests are free.
          </li>
          <li>
            <strong>Session cookie.</strong> The cookie <code>livespot_sid</code> stores a session id so the same profile can be recognized.
            It is HttpOnly and lasts up to one year.
          </li>
          <li>
            <strong>Location.</strong> A request stores the chosen map points, place name, optional camera direction, and the request text.
            My Location asks the browser for location permission and uses it on the device to center the map.
            That location is not saved on the server unless it becomes a request or a submitted capture.
          </li>
          <li>
            <strong>Camera and uploads.</strong> A person fulfilling a request can use the camera or upload a photo or video.
            A photo is compressed on the device to a JPEG before upload, and the file is stored on the server. The app does not read GPS from the photo file.
            Submitting with GPS stores the device location at submit time, together with the capture time. If that location is within 25 km of the request, the capture is marked GPS verified.
            A demo-location submit stores the request’s own map point and marks the capture as a demo location.
          </li>
          <li>
            <strong>Restaurant and hotel reviews.</strong> You can write a review for today about a restaurant or hotel from the map.
            The app stores a photo, a rating from 1 to 5, a short text, and the display name. If a location is sent when posting, an approximate location is stored so the review can be marked on site when the writer was within about 150 meters.
            Anyone can report a review. After a few reports it is hidden.
          </li>
          <li>
            <strong>On-device storage.</strong> The device stores the map style choice and whether the install banner was dismissed.
          </li>
        </ul>

        <h2>Who can see uploads</h2>
        <p>
          Open and fulfilled requests, and today’s reviews, including the display name, place, description, uploaded media, shot points, and submit location, are shown to anyone who can open the app.
          An uploaded file is also available at its direct URL, with no sign-in check.
        </p>

        <h2>How long data is stored</h2>
        <p>
          Profiles, sessions, requests, uploads, reviews, and wallet records stay in the database. There is currently no automatic deletion after a request expires.
          An expired request remains stored even though it can no longer be fulfilled.
          You can delete the data from the app, or read how to do that on the data deletion page.
        </p>

        <h2>Third-party services</h2>
        <ul>
          <li>Map tiles load from OpenStreetMap, and from Esri ArcGIS if those tiles are unavailable. A tile request includes the viewed map area and the browser IP address.</li>
          <li>Place search and reverse lookup are sent from the server to OpenStreetMap Nominatim, and to Komoot Photon when needed. The search text or coordinates are sent.</li>
          <li>Restaurant and hotel search and map pins use an OpenStreetMap index stored on the server. © OpenStreetMap contributors, available under the ODbL. If that index is not loaded yet, the visible map area is sent to Overpass or Nominatim.</li>
          <li>The app and its database are hosted by the site’s hosting provider.</li>
        </ul>

        <h2>Payments</h2>
        <p>There are currently no payments, purchases, or card processing. New requests are free.</p>

        <h2>Children</h2>
        <p>PeekSpot is not directed at children under 13, and we do not knowingly collect data from children under 13.</p>

        <h2>Data deletion</h2>
        <p>
          In the app, the requests list includes <strong>Delete my data</strong> (<span lang="he">מחק את הנתונים שלי</span>).
          After confirmation, the server deletes the anonymous profile, sessions, that profile’s requests, uploads and their files, reviews, and ledger rows.
          The session and on-device storage are cleared, and the app starts again with a new profile.
        </p>
        <p>
          The full instructions are on the <Link href="/delete-account">data deletion</Link> page.
          If you cannot open the app, you can also email{" "}
          <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
          {" "}and include the display name. We will delete the data tied to that request unless the law requires us to keep it.
        </p>
      </article>
    </main>
  );
}
