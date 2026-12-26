import { useMemo, useState } from 'react';
import { useAccumulated } from '../../shared/hooks';

export interface ProviderToggles {
    known: string[] | null;
    /** Null follows all providers as new data arrives. */
    enabled: Set<string> | null;
    setEnabled: (selection: Set<string> | null) => void;
}

export function useProviderToggles(codes: string[] | undefined): ProviderToggles {
    const seen = useAccumulated(codes ?? []);
    const known = useMemo(() => [...seen].sort(), [seen]);
    const [enabled, setEnabled] = useState<Set<string> | null>(null);
    return { known: codes === undefined ? null : known, enabled, setEnabled };
}
