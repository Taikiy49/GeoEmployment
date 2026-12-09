import { useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { appClient } from '@/api/localClient';


export default function PageNotFound({}) {
    const location = useLocation();
    const pageName = location.pathname.substring(1);

    const { data: authData, isFetched } = useQuery({
        queryKey: ['user'],
        queryFn: async () => {
            try {
                const user = await appClient.auth.me();
                return { user, isAuthenticated: true };
            } catch (error) {
                return { user: null, isAuthenticated: false };
            }
        }
    });
    
    return (
        <main className="min-h-screen flex items-center justify-center bg-brand-soft p-6">
            <div className="max-w-md w-full">
                <div className="text-center space-y-6">
                    {/* 404 Error Code */}
                    <div className="space-y-2">
                        <h1 className="brand-page-title">404</h1>
                        <div className="mx-auto h-0.5 w-16 bg-brand-accent"></div>
                    </div>
                    
                    {/* Main Message */}
                    <div className="space-y-3">
                        <h2 className="brand-section-title">
                            Page Not Found
                        </h2>
                        <p className="brand-copy">
                            The page <span className="break-all font-medium text-brand">“{pageName}”</span> could not be found in this application.
                        </p>
                    </div>
                    
                    {/* Admin Note */}
                    {isFetched && authData.isAuthenticated && authData.user?.role === 'admin' && (
                        <div className="mt-8 rounded-xl border border-brand-line bg-white p-4">
                            <div className="flex items-start space-x-3">
                                <div className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-soft">
                                    <div className="h-2 w-2 rounded-full bg-brand-accent"></div>
                                </div>
                                <div className="text-left space-y-1">
                                    <p className="brand-label">Admin Note</p>
                                    <p className="brand-support">
                                        This could mean that the AI hasn't implemented this page yet. Ask it to implement it in the chat.
                                    </p>
                                </div>
                            </div>
                        </div>
                    )}
                    
                    {/* Action Button */}
                    <div className="pt-6">
                        <a
                            href="/"
                            className="brand-control brand-control--primary inline-flex items-center px-4 py-2"
                        >
                            <svg aria-hidden="true" className="mr-2 h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
                            </svg>
                            Go Home
                        </a>
                    </div>
                </div>
            </div>
        </main>
    )
}
