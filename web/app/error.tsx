'use client';
export default function ErrorPage({ reset }: {
    reset: () => void;
}) { return <section><h1>Workspace unavailable</h1><p>The service could not load this page.</p><button onClick={reset}>Try again</button></section>; }
