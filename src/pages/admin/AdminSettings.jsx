import React from 'react';
import { CheckCircle2, FileText, LockKeyhole, Mail, ShieldCheck, UserRoundCheck } from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';

const Card = ({ icon: Icon, title, description, children }) => (
  <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
    <div className="flex items-start gap-3">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand-hover">
        <Icon aria-hidden="true" className="h-4 w-4" />
      </div>
      <div className="min-w-0 flex-1">
        <h2 className="brand-section-title">{title}</h2>
        {description && <p className="brand-support mt-1">{description}</p>}
      </div>
    </div>
    <div className="mt-5">{children}</div>
  </section>
);

const Account = ({ name, email }) => (
  <div className="flex items-center gap-2 rounded-xl border border-brand-line bg-brand-soft px-3 py-3 sm:gap-3 sm:px-4">
    <div aria-hidden="true" className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-xs font-semibold text-brand-hover shadow-sm sm:flex">{name[0]}</div>
    <div className="min-w-0 flex-1">
      <div className="brand-label [overflow-wrap:anywhere]">{name}</div>
      <div className="brand-meta [overflow-wrap:anywhere]">{email}</div>
    </div>
    <span className="shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-800">Authorized</span>
  </div>
);

export default function AdminSettings() {
  return (
    <AdminLayout>
      <div className="mx-auto max-w-4xl space-y-5">
        <header>
          <h1 className="brand-page-title">Access & Security</h1>
          <p className="brand-copy mt-2 max-w-[70ch]">A clear view of who can access applicant records and where submissions are delivered.</p>
        </header>

        <div className="grid gap-5 lg:grid-cols-2">
          <Card icon={UserRoundCheck} title="Authorized HR accounts" description="Only these Microsoft work accounts can enter the portal.">
            <div className="space-y-2">
              <Account name="Taiki Yamashita" email="tyamashita@geolabs.net" />
              <Account name="Lola Loui-Mishima" email="lola@geolabs.net" />
            </div>
            <p className="brand-support mt-3">Access changes require a server configuration update by IT. This prevents an accidental invitation from granting access to confidential records.</p>
          </Card>

          <Card icon={Mail} title="Application delivery" description="Every completed submission is sent to HR and retained in this portal.">
            <div className="space-y-2">
              {['employment@geolabs.net', 'tyamashita@geolabs.net'].map(email => (
                <div key={email} className="brand-label flex items-center gap-2 rounded-xl border border-brand-line px-4 py-3">
                  <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0 text-emerald-700" /> <span className="min-w-0 [overflow-wrap:anywhere]">{email}</span>
                </div>
              ))}
            </div>
          </Card>

          <Card icon={FileText} title="Application documents" description="Each submission is organized for HR review and supervisor forwarding.">
            <ul className="brand-support space-y-2">
              {['Supervisor-facing employment application', 'EEO self-identification form', 'Veteran self-identification form', 'Alcohol and drug testing agreement', 'Applicant résumé'].map(item => (
                <li key={item} className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" />{item}</li>
              ))}
            </ul>
          </Card>

          <Card icon={LockKeyhole} title="Confidentiality controls" description="Sensitive records are protected throughout the hiring process.">
            <ul className="brand-support space-y-2">
              <li className="flex gap-2"><ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" />Microsoft authentication is required for every admin page and file.</li>
              <li className="flex gap-2"><ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" />EEO and veteran files are labeled restricted.</li>
              <li className="flex gap-2"><ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" />Stage changes and recruiter notes are recorded in the audit trail.</li>
            </ul>
          </Card>
        </div>
      </div>
    </AdminLayout>
  );
}
