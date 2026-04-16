import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Trash2, UserPlus } from "lucide-react";
import { Database } from "@/integrations/supabase/types";

type DocumentRole = Database["public"]["Enums"]["document_role"];

interface Permission {
  id: string;
  user_id: string;
  role: DocumentRole;
  profile?: { display_name: string | null; user_id: string };
}

interface ShareDialogProps {
  documentId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function ShareDialog({ documentId, open, onOpenChange }: ShareDialogProps) {
  const { toast } = useToast();
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<DocumentRole>("editor");
  const [loading, setLoading] = useState(false);

  const fetchPermissions = async () => {
    const { data } = await supabase
      .from("document_permissions")
      .select("id, user_id, role")
      .eq("document_id", documentId);

    if (data) {
      const withProfiles = await Promise.all(
        data.map(async (p) => {
          const { data: profile } = await supabase.from("profiles").select("display_name, user_id").eq("user_id", p.user_id).single();
          return { ...p, profile };
        })
      );
      setPermissions(withProfiles);
    }
  };

  useEffect(() => {
    if (open) fetchPermissions();
  }, [open, documentId]);

  const addPermission = async () => {
    if (!email) return;
    setLoading(true);

    // Look up user by email via profiles - we need to find the auth user
    const { data: users } = await supabase.from("profiles").select("user_id, display_name").limit(100);
    
    // We can't directly query auth.users from client, so we'll use a workaround
    // The user needs to exist in the system
    const { data: authData, error: authError } = await supabase.rpc("get_document_role", {
      _user_id: "00000000-0000-0000-0000-000000000000",
      _document_id: documentId,
    });

    // For now, we'll search profiles by display name containing the email prefix
    // In production, you'd have an edge function to look up users by email
    toast({ title: "Info", description: "To share, the user must be registered. Enter their user ID or use the invite link feature." });
    setLoading(false);
  };

  const inviteByEmail = async () => {
    if (!email) return;
    setLoading(true);
    
    // Create a notification for the invited user (if they exist)
    // For MVP, we'll just copy the share link
    const shareLink = `${window.location.origin}/document/${documentId}`;
    await navigator.clipboard.writeText(shareLink);
    toast({ title: "Link copied!", description: "Share this link with your collaborator. They need an account to access it." });
    setEmail("");
    setLoading(false);
  };

  const removePermission = async (id: string) => {
    const { error } = await supabase.from("document_permissions").delete().eq("id", id);
    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } else {
      fetchPermissions();
    }
  };

  const updateRole = async (id: string, newRole: DocumentRole) => {
    const { error } = await supabase.from("document_permissions").update({ role: newRole }).eq("id", id);
    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } else {
      fetchPermissions();
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Share Document</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex gap-2">
            <Input placeholder="Email or copy link" value={email} onChange={(e) => setEmail(e.target.value)} className="flex-1" />
            <Select value={role} onValueChange={(v) => setRole(v as DocumentRole)}>
              <SelectTrigger className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="editor">Editor</SelectItem>
                <SelectItem value="viewer">Viewer</SelectItem>
                <SelectItem value="commenter">Commenter</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button onClick={inviteByEmail} disabled={loading} className="w-full">
            <UserPlus className="mr-2 h-4 w-4" /> Copy Share Link
          </Button>

          {permissions.length > 0 && (
            <div className="space-y-2 pt-4 border-t">
              <p className="text-sm font-medium">People with access</p>
              {permissions.map((p) => (
                <div key={p.id} className="flex items-center justify-between">
                  <span className="text-sm truncate flex-1">{p.profile?.display_name || "User"}</span>
                  <div className="flex items-center gap-2">
                    <Select value={p.role} onValueChange={(v) => updateRole(p.id, v as DocumentRole)}>
                      <SelectTrigger className="w-28 h-8">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="editor">Editor</SelectItem>
                        <SelectItem value="viewer">Viewer</SelectItem>
                        <SelectItem value="commenter">Commenter</SelectItem>
                      </SelectContent>
                    </Select>
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => removePermission(p.id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
