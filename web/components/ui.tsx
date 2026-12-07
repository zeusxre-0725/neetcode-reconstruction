import { AlertCircle, CheckCircle2, FolderOpen, Info, LoaderCircle, TriangleAlert } from 'lucide-react';
import type { ComponentPropsWithRef, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react';

type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'error';
type ButtonProps = ComponentPropsWithRef<'button'>;

export function Button({ variant = 'secondary', className = '', type = 'button', ...props }: ButtonProps & {
    variant?: 'primary' | 'secondary';
}) {
    return <button type={type} className={`button ${variant} ${className}`.trim()} {...props} />;
}

export function IconButton({ label, children, ...props }: ButtonProps & { label: string }) {
    return <Button {...props} className={`icon-button ${props.className ?? ''}`.trim()} aria-label={label} title={label}>{children}</Button>;
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
    return <article className={`panel ${className}`.trim()}>{children}</article>;
}

export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
    return <span className="pill" data-tone={tone}>{children}</span>;
}

export function Difficulty({ level }: { level: string }) {
    const tone = level === 'easy' ? 'success' : level === 'medium' ? 'warning' : level === 'hard' ? 'error' : 'neutral';
    return <Badge tone={tone}>{level}</Badge>;
}

export function Input({ className = '', ...props }: InputHTMLAttributes<HTMLInputElement>) {
    return <input className={`input ${className}`.trim()} {...props} />;
}

export function Select({ className = '', ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
    return <select className={`select ${className}`.trim()} {...props} />;
}

export function PageHeader({ eyebrow, title, action, children }: {
    eyebrow?: string; title: string; action?: ReactNode; children?: ReactNode;
}) {
    return <header className="page-header"><div className="title-line track-header"><div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}<h1>{title}</h1>
    </div>{action}</div>{children}</header>;
}

export function SectionHeader({ title, meta }: { title: string; meta?: ReactNode }) {
    return <div className="section-title"><h2>{title}</h2>{meta && <span className="section-meta">{meta}</span>}</div>;
}

export function ProgressMeter({ value, total, label }: { value: number; total: number; label: string }) {
    return <div className="progress-meter"><span><b>{value}/{total}</b> {label}</span>
        {total > 0 && <progress value={value} max={total} aria-label={label} />}</div>;
}

export function Feedback({ tone = 'info', children }: { tone?: Exclude<Tone, 'neutral'>; children: ReactNode }) {
    const Icon = { info: Info, success: CheckCircle2, warning: TriangleAlert, error: AlertCircle }[tone];
    return <div className="feedback" data-tone={tone} role={tone === 'error' ? 'alert' : 'status'}>
        <Icon size={17} aria-hidden="true" /><div>{children}</div>
    </div>;
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
    return <div className="empty"><FolderOpen size={24} aria-hidden="true" /><div className="empty-body">
        <h2>{title}</h2>{children && <p>{children}</p>}{action}
    </div></div>;
}

export function LoadingState({ children, skeleton = false }: { children: ReactNode; skeleton?: boolean }) {
    return <div className="loading-state"><p className="loading-label" role="status">
        <LoaderCircle size={17} aria-hidden="true" />{children}
    </p>{skeleton && <div className="skeleton" aria-hidden="true"><span /><span /><span /></div>}</div>;
}
