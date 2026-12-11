import { Icon } from '../components/ui';
import { useI18n } from '../i18n';
import type { MessageKey } from '../locales';

/** Trang tạm cho màn hình chưa chuyển sang hệ thống mới (hoặc 404). */
export default function Placeholder({ titleKey, part }: { titleKey: MessageKey; part?: string }) {
  const { t } = useI18n();
  return (
    <section className="panel p-gutter-xl flex flex-col items-start gap-gutter-md">
      <Icon name={part ? 'construction' : 'search_off'} className="text-[28px] text-on-surface-variant" />
      <h2 className="text-headline-md">{t(titleKey)}</h2>
      {part && (
        <>
          <p className="text-body-md text-on-surface-variant">{t('page.comingSoon')}</p>
          <p className="text-label-md text-on-surface-variant">{t('page.comingIn', { part })}</p>
        </>
      )}
    </section>
  );
}
