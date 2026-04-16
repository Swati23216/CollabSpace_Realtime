import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { X, History, RotateCcw, Clock } from "lucide-react";
import { format } from "date-fns";

interface Version {
  id: string;
  version_number: number;
  label: string | null;
  content: any;
  created_by: string;
  created_at: string;
  profile?: { display_name: string | null };
}

interface VersionHistoryProps {
  documentId: string;
  onClose: () => void;
  onRestore: (content: any) => void;
}

export default function VersionHistory({ documentId, onClose, onRestore }: VersionHistoryProps) {
  const [versions, setVersions] = useState<Version[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchVersions = async () => {
      const { data } = await supabase
        .from("document_versions")
        .select("*")
        .eq("document_id", documentId)
        .order("version_number", { ascending: false });

      if (data) {
        const userIds = [...new Set(data.map((v) => v.created_by))];
        const { data: profiles } = await supabase.from("profiles").select("user_id, display_name").in("user_id", userIds);
        const profileMap = new Map(profiles?.map((p) => [p.user_id, p]) || []);

        setVersions(
          data.map((v) => ({
            ...v,
            profile: profileMap.get(v.created_by) || undefined,
          }))
        );
      }
      setLoading(false);
    };

    fetchVersions();
  }, [documentId]);

  return (
    <div className="w-80 border-l bg-card flex flex-col">
      <div className="flex items-center justify-between p-4 border-b">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4" />
          <span className="font-semibold text-sm">Version History</span>
        </div>
        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onClose}>
          <X className="h-4 w-4" />
        </Button>
      </div>

      <ScrollArea className="flex-1">
        {loading ? (
          <div className="flex justify-center py-8">
            <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary" />
          </div>
        ) : versions.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <Clock className="mx-auto h-8 w-8 mb-2 opacity-50" />
            <p className="text-sm">No versions saved yet</p>
            <p className="text-xs mt-1">Click "Save Version" to create a snapshot</p>
          </div>
        ) : (
          <div className="p-2">
            {versions.map((v) => (
              <div key={v.id} className="p-3 rounded-lg hover:bg-muted/50 transition-colors mb-1">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium">{v.label || `Version ${v.version_number}`}</p>
                    <p className="text-xs text-muted-foreground">
                      {v.profile?.display_name || "User"} • {format(new Date(v.created_at), "MMM d, h:mm a")}
                    </p>
                  </div>
                  <Button variant="ghost" size="sm" className="h-8" onClick={() => onRestore(v.content)}>
                    <RotateCcw className="h-3 w-3 mr-1" /> Restore
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </ScrollArea>
    </div>
  );
}
