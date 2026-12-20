import { T } from "@/components/i18n/t";
import { noticeText, type SiteSettings } from "@/lib/settings/site";

/**
 * What admins tell students where they post (P3.14, /admin/settings): their notice, if any, and, while new works and
 * edits are off, that the form is closed. The server refuses them then anyway (postingRefusal in posting.ts).
 */
export function SiteNotice({ settings }: { settings: SiteSettings }) {
  const notice = noticeText(settings);
  if (settings.accepting && !notice) return null;
  const colours = settings.accepting ? "bg-wall-deep" : "bg-danger-soft text-danger";
  return (
    <div role="status" className={`mt-6 rounded-lg px-4 py-3 text-sm ${colours}`}>
      {!settings.accepting && (
        <p className="font-semibold">
          <T
            vi="Triển lãm đang tạm ngưng nhận tranh và bản sửa. Em quay lại sau nhé."
            en="The exhibition is not taking new works or edits for now. Please come back later."
          />
        </p>
      )}
      {notice && <T as="div" className={settings.accepting ? undefined : "mt-1"} vi={notice.vi} en={notice.en} />}
    </div>
  );
}
