import { origin } from '@/lib/server';
import { forward } from '@/lib/proxy';
type Context = {
    params: Promise<{
        path: string[];
    }>;
};
async function handle(request: Request, { params }: Context) {
    return forward(request, (await params).path, origin());
}
export { handle as GET, handle as POST, handle as PUT, handle as DELETE };
