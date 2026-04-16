import { useState, useEffect, useCallback, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import Highlight from "@tiptap/extension-highlight";
import Underline from "@tiptap/extension-underline";
import TextAlign from "@tiptap/extension-text-align";
import Link from "@tiptap/extension-link";
import { TextStyle } from "@tiptap/extension-text-style";
import Color from "@tiptap/extension-color";
import Image from "@tiptap/extension-image";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import EditorToolbar from "@/components/editor/EditorToolbar";
import PresenceIndicator from "@/components/editor/PresenceIndicator";
import CommentsSidebar from "@/components/editor/CommentsSidebar";
import VersionHistory from "@/components/editor/VersionHistory";
import { ArrowLeft, Save, MessageSquare, History, Share2, Wifi, WifiOff, Users } from "lucide-react";
import ShareDialog from "@/components/ShareDialog";
import { Tables } from "@/integrations/supabase/types";
import { Json } from "@/integrations/supabase/types";

type Document = Tables<"documents">;

export default function DocumentEditor() {
  const { id } = useParams<{ id: string }>();
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [document, setDocument] = useState<Document | null>(null);
  const [title, setTitle] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [showVersions, setShowVersions] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [activeUsers, setActiveUsers] = useState<Array<{ user_id: string; display_name: string; cursor_color: string }>>([]);
  const [userRole, setUserRole] = useState<string | null>(null);
  const saveTimeoutRef = useRef<NodeJS.Timeout>();
  const lastSavedContent = useRef<string>("");

  const editor = useEditor({
    extensions: [
      StarterKit,
      Placeholder.configure({ placeholder: "Start writing..." }),
      Highlight.configure({ multicolor: true }),
      Underline,
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      Link.configure({ openOnClick: false }),
      TextStyle,
      Color,
      Image,
    ],
    editable: userRole === "owner" || userRole === "editor",
    onUpdate: ({ editor }) => {
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
      saveTimeoutRef.current = setTimeout(() => {
        autoSave(editor.getJSON());
      }, 1000);
    },
  });

  // Update editor editable state when role changes
  useEffect(() => {
    if (editor) {
      editor.setEditable(userRole === "owner" || userRole === "editor");
    }
  }, [userRole, editor]);

  const autoSave = useCallback(async (content: any) => {
    if (!id || !user) return;
    const contentStr = JSON.stringify(content);
    if (contentStr === lastSavedContent.current) return;

    setSaving(true);
    const { error } = await supabase
      .from("documents")
      .update({ content: content as Json })
      .eq("id", id);

    if (!error) {
      lastSavedContent.current = contentStr;
    }
    setSaving(false);
  }, [id, user]);

  const saveVersion = async () => {
    if (!id || !user || !editor) return;
    const { data: versions } = await supabase
      .from("document_versions")
      .select("version_number")
      .eq("document_id", id)
      .order("version_number", { ascending: false })
      .limit(1);

    const nextVersion = (versions?.[0]?.version_number || 0) + 1;

    const { error } = await supabase.from("document_versions").insert({
      document_id: id,
      content: editor.getJSON() as Json,
      version_number: nextVersion,
      created_by: user.id,
      label: `Version ${nextVersion}`,
    });

    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Version saved", description: `Version ${nextVersion} created` });
    }
  };

  // Fetch document
  useEffect(() => {
    if (!id || !user) return;

    const fetchDoc = async () => {
      const { data, error } = await supabase
        .from("documents")
        .select("*")
        .eq("id", id)
        .single();

      if (error || !data) {
        toast({ title: "Error", description: "Document not found", variant: "destructive" });
        navigate("/dashboard");
        return;
      }

      setDocument(data);
      setTitle(data.title);

      // Determine role
      if (data.owner_id === user.id) {
        setUserRole("owner");
      } else {
        const { data: perm } = await supabase
          .from("document_permissions")
          .select("role")
          .eq("document_id", id)
          .eq("user_id", user.id)
          .single();
        setUserRole(perm?.role || null);
      }

      if (data.content && editor) {
        const content = data.content as any;
        if (content.type === "doc") {
          editor.commands.setContent(content);
          lastSavedContent.current = JSON.stringify(content);
        }
      }

      setLoading(false);
    };

    fetchDoc();
  }, [id, user, editor]);

  // Realtime presence
  useEffect(() => {
    if (!id || !user || !profile) return;

    const channel = supabase.channel(`document:${id}`, {
      config: { presence: { key: user.id } },
    });

    channel
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState();
        const users = Object.values(state).flat().map((u: any) => ({
          user_id: u.user_id,
          display_name: u.display_name,
          cursor_color: u.cursor_color,
        }));
        setActiveUsers(users.filter((u) => u.user_id !== user.id));
      })
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          await channel.track({
            user_id: user.id,
            display_name: profile.display_name || "Anonymous",
            cursor_color: profile.cursor_color,
          });
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [id, user, profile]);

  // Realtime document updates from other users
  useEffect(() => {
    if (!id) return;

    const channel = supabase
      .channel(`doc-changes:${id}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "documents", filter: `id=eq.${id}` }, (payload) => {
        const newContent = payload.new.content as any;
        if (editor && newContent && JSON.stringify(newContent) !== lastSavedContent.current) {
          const currentPos = editor.state.selection.from;
          editor.commands.setContent(newContent, { emitUpdate: false });
          // Try to restore cursor position
          try {
            editor.commands.setTextSelection(Math.min(currentPos, editor.state.doc.content.size));
          } catch {}
          lastSavedContent.current = JSON.stringify(newContent);
        }
        if (payload.new.title !== title) {
          setTitle(payload.new.title);
        }
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [id, editor, title]);

  // Online/offline detection
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const updateTitle = async (newTitle: string) => {
    setTitle(newTitle);
    if (!id) return;
    await supabase.from("documents").update({ title: newTitle }).eq("id", id);
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  const canEdit = userRole === "owner" || userRole === "editor";

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Offline banner */}
      {!isOnline && (
        <div className="bg-destructive text-destructive-foreground text-center py-2 text-sm flex items-center justify-center gap-2">
          <WifiOff className="h-4 w-4" />
          You're offline. Changes will sync when you reconnect.
        </div>
      )}

      {/* Header */}
      <header className="border-b bg-card">
        <div className="flex items-center justify-between h-14 px-4">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" onClick={() => navigate("/dashboard")}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <Input
              value={title}
              onChange={(e) => updateTitle(e.target.value)}
              className="border-none text-lg font-semibold h-auto p-0 focus-visible:ring-0 max-w-xs"
              disabled={!canEdit}
            />
            {saving && <span className="text-xs text-muted-foreground">Saving...</span>}
            {!saving && isOnline && <span className="text-xs text-muted-foreground flex items-center gap-1"><Wifi className="h-3 w-3" /> Saved</span>}
          </div>

          <div className="flex items-center gap-2">
            <PresenceIndicator users={activeUsers} />

            <Button variant="ghost" size="sm" onClick={() => setShowComments(!showComments)}>
              <MessageSquare className="h-4 w-4 mr-1" /> Comments
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setShowVersions(!showVersions)}>
              <History className="h-4 w-4 mr-1" /> History
            </Button>
            {canEdit && (
              <Button variant="outline" size="sm" onClick={saveVersion}>
                <Save className="h-4 w-4 mr-1" /> Save Version
              </Button>
            )}
            {userRole === "owner" && (
              <Button variant="outline" size="sm" onClick={() => setShowShare(true)}>
                <Share2 className="h-4 w-4 mr-1" /> Share
              </Button>
            )}
          </div>
        </div>

        {/* Editor Toolbar */}
        {canEdit && editor && <EditorToolbar editor={editor} />}
      </header>

      {/* Editor + Sidebars */}
      <div className="flex flex-1 overflow-hidden">
        <div className="flex-1 overflow-y-auto">
          <div className="max-w-4xl mx-auto tiptap-editor">
            <EditorContent editor={editor} />
          </div>
        </div>

        {showComments && id && (
          <CommentsSidebar documentId={id} onClose={() => setShowComments(false)} />
        )}

        {showVersions && id && (
          <VersionHistory
            documentId={id}
            onClose={() => setShowVersions(false)}
            onRestore={(content) => {
              if (editor) {
                editor.commands.setContent(content);
                autoSave(content);
                setShowVersions(false);
              }
            }}
          />
        )}
      </div>

      {showShare && id && (
        <ShareDialog documentId={id} open={showShare} onOpenChange={setShowShare} />
      )}
    </div>
  );
}
