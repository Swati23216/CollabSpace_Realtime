import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { X, Send, CheckCircle, MessageSquare, Reply } from "lucide-react";
import { format } from "date-fns";

interface Comment {
  id: string;
  content: string;
  user_id: string;
  parent_id: string | null;
  resolved: boolean;
  created_at: string;
  profile?: { display_name: string | null; cursor_color: string };
  replies?: Comment[];
}

interface CommentsSidebarProps {
  documentId: string;
  onClose: () => void;
}

export default function CommentsSidebar({ documentId, onClose }: CommentsSidebarProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState("");
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");

  const fetchComments = async () => {
    const { data } = await supabase
      .from("comments")
      .select("*")
      .eq("document_id", documentId)
      .order("created_at", { ascending: true });

    if (data) {
      // Fetch profiles
      const userIds = [...new Set(data.map((c) => c.user_id))];
      const { data: profiles } = await supabase.from("profiles").select("user_id, display_name, cursor_color").in("user_id", userIds);

      const profileMap = new Map(profiles?.map((p) => [p.user_id, p]) || []);

      // Build thread tree
      const topLevel: Comment[] = [];
      const replyMap = new Map<string, Comment[]>();

      data.forEach((c) => {
        const comment: Comment = { ...c, profile: profileMap.get(c.user_id) || undefined };
        if (c.parent_id) {
          if (!replyMap.has(c.parent_id)) replyMap.set(c.parent_id, []);
          replyMap.get(c.parent_id)!.push(comment);
        } else {
          topLevel.push(comment);
        }
      });

      topLevel.forEach((c) => {
        c.replies = replyMap.get(c.id) || [];
      });

      setComments(topLevel);
    }
  };

  useEffect(() => {
    fetchComments();

    const channel = supabase
      .channel(`comments:${documentId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "comments", filter: `document_id=eq.${documentId}` }, () => {
        fetchComments();
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [documentId]);

  const addComment = async () => {
    if (!newComment.trim() || !user) return;
    const { error } = await supabase.from("comments").insert({
      document_id: documentId,
      user_id: user.id,
      content: newComment.trim(),
    });
    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } else {
      setNewComment("");
    }
  };

  const addReply = async (parentId: string) => {
    if (!replyText.trim() || !user) return;
    const { error } = await supabase.from("comments").insert({
      document_id: documentId,
      user_id: user.id,
      content: replyText.trim(),
      parent_id: parentId,
    });
    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } else {
      setReplyText("");
      setReplyTo(null);
    }
  };

  const resolveComment = async (id: string, resolved: boolean) => {
    await supabase.from("comments").update({ resolved: !resolved }).eq("id", id);
  };

  const renderComment = (comment: Comment, isReply = false) => (
    <div key={comment.id} className={`${isReply ? "ml-6 border-l-2 border-muted pl-3" : "border-b pb-4"} mb-3`}>
      <div className="flex items-start gap-2">
        <div
          className="h-6 w-6 rounded-full flex items-center justify-center text-xs font-medium text-primary-foreground shrink-0"
          style={{ backgroundColor: comment.profile?.cursor_color || "hsl(var(--primary))" }}
        >
          {comment.profile?.display_name?.[0]?.toUpperCase() || "?"}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">{comment.profile?.display_name || "User"}</span>
            <span className="text-xs text-muted-foreground">{format(new Date(comment.created_at), "MMM d, h:mm a")}</span>
            {comment.resolved && <Badge variant="secondary" className="text-xs">Resolved</Badge>}
          </div>
          <p className="text-sm mt-1">{comment.content}</p>
          {!isReply && (
            <div className="flex items-center gap-2 mt-2">
              <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setReplyTo(replyTo === comment.id ? null : comment.id)}>
                <Reply className="h-3 w-3 mr-1" /> Reply
              </Button>
              {user?.id === comment.user_id && (
                <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => resolveComment(comment.id, comment.resolved)}>
                  <CheckCircle className="h-3 w-3 mr-1" /> {comment.resolved ? "Reopen" : "Resolve"}
                </Button>
              )}
            </div>
          )}
        </div>
      </div>

      {comment.replies?.map((r) => renderComment(r, true))}

      {replyTo === comment.id && (
        <div className="ml-8 mt-2 flex gap-2">
          <Textarea
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            placeholder="Write a reply..."
            className="min-h-[60px] text-sm"
          />
          <Button size="icon" className="shrink-0" onClick={() => addReply(comment.id)}>
            <Send className="h-4 w-4" />
          </Button>
        </div>
      )}
    </div>
  );

  return (
    <div className="w-80 border-l bg-card flex flex-col">
      <div className="flex items-center justify-between p-4 border-b">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4" />
          <span className="font-semibold text-sm">Comments</span>
          <Badge variant="secondary" className="text-xs">{comments.length}</Badge>
        </div>
        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onClose}>
          <X className="h-4 w-4" />
        </Button>
      </div>

      <ScrollArea className="flex-1 p-4">
        {comments.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <MessageSquare className="mx-auto h-8 w-8 mb-2 opacity-50" />
            <p className="text-sm">No comments yet</p>
          </div>
        ) : (
          comments.map((c) => renderComment(c))
        )}
      </ScrollArea>

      <div className="p-4 border-t">
        <div className="flex gap-2">
          <Textarea
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
            placeholder="Add a comment..."
            className="min-h-[60px] text-sm"
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                addComment();
              }
            }}
          />
          <Button size="icon" className="shrink-0" onClick={addComment} disabled={!newComment.trim()}>
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
