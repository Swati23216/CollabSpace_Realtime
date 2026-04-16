import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Plus, Search, FileText, MoreVertical, Trash2, Edit, Share2, LogOut, Bell, User, Clock, Grid, List } from "lucide-react";
import { format } from "date-fns";
import NotificationPanel from "@/components/NotificationPanel";
import ShareDialog from "@/components/ShareDialog";

interface DocumentWithRole {
  id: string;
  title: string;
  owner_id: string;
  created_at: string;
  updated_at: string;
  role?: string;
}

export default function Dashboard() {
  const { user, profile, signOut } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [documents, setDocuments] = useState<DocumentWithRole[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameTitle, setRenameTitle] = useState("");
  const [shareDocId, setShareDocId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [showNotifications, setShowNotifications] = useState(false);

  const fetchDocuments = async () => {
    if (!user) return;
    const { data, error } = await supabase
      .from("documents")
      .select("id, title, owner_id, created_at, updated_at")
      .is("deleted_at", null)
      .order("updated_at", { ascending: false });

    if (!error && data) {
      const docsWithRoles = await Promise.all(
        data.map(async (doc) => {
          let role = doc.owner_id === user.id ? "owner" : undefined;
          if (!role) {
            const { data: perm } = await supabase
              .from("document_permissions")
              .select("role")
              .eq("document_id", doc.id)
              .eq("user_id", user.id)
              .single();
            role = perm?.role;
          }
          return { ...doc, role };
        })
      );
      setDocuments(docsWithRoles);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchDocuments();
  }, [user]);

  const createDocument = async () => {
    if (!user) return;
    const { data, error } = await supabase
      .from("documents")
      .insert({ title: newTitle || "Untitled Document", owner_id: user.id, content: { type: "doc", content: [{ type: "paragraph" }] } })
      .select()
      .single();
    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } else if (data) {
      setCreateOpen(false);
      setNewTitle("");
      navigate(`/document/${data.id}`);
    }
  };

  const deleteDocument = async (id: string) => {
    const { error } = await supabase.from("documents").update({ deleted_at: new Date().toISOString() }).eq("id", id);
    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Document deleted" });
      fetchDocuments();
    }
  };

  const renameDocument = async () => {
    if (!renameId) return;
    const { error } = await supabase.from("documents").update({ title: renameTitle }).eq("id", renameId);
    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } else {
      setRenameId(null);
      fetchDocuments();
    }
  };

  const filteredDocs = documents.filter((d) =>
    d.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const getRoleBadge = (role?: string) => {
    if (!role) return null;
    const colors: Record<string, string> = {
      owner: "bg-primary/10 text-primary",
      editor: "bg-emerald-500/10 text-emerald-600",
      viewer: "bg-muted text-muted-foreground",
      commenter: "bg-amber-500/10 text-amber-600",
    };
    return <Badge variant="secondary" className={colors[role] || ""}>{role}</Badge>;
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b bg-card">
        <div className="container mx-auto flex items-center justify-between h-16 px-4">
          <div className="flex items-center gap-2">
            <FileText className="h-6 w-6 text-primary" />
            <h1 className="text-xl font-bold">CollabDocs</h1>
          </div>
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" className="relative" onClick={() => setShowNotifications(!showNotifications)}>
              <Bell className="h-5 w-5" />
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon">
                  <User className="h-5 w-5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem disabled className="text-sm text-muted-foreground">
                  {profile?.display_name || user?.email}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={signOut}>
                  <LogOut className="mr-2 h-4 w-4" /> Sign Out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      {showNotifications && (
        <NotificationPanel onClose={() => setShowNotifications(false)} />
      )}

      {/* Main */}
      <main className="container mx-auto px-4 py-8">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
          <div>
            <h2 className="text-2xl font-bold">My Documents</h2>
            <p className="text-muted-foreground">Create, edit, and collaborate in real-time</p>
          </div>
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="mr-2 h-4 w-4" /> New Document
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Create New Document</DialogTitle>
              </DialogHeader>
              <Input placeholder="Document title" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} onKeyDown={(e) => e.key === "Enter" && createDocument()} />
              <DialogFooter>
                <Button onClick={createDocument}>Create</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>

        {/* Search & View Toggle */}
        <div className="flex items-center gap-3 mb-6">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search documents..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="pl-10" />
          </div>
          <Button variant="outline" size="icon" onClick={() => setViewMode(viewMode === "grid" ? "list" : "grid")}>
            {viewMode === "grid" ? <List className="h-4 w-4" /> : <Grid className="h-4 w-4" />}
          </Button>
        </div>

        {/* Documents */}
        {loading ? (
          <div className="flex justify-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
          </div>
        ) : filteredDocs.length === 0 ? (
          <div className="text-center py-16">
            <FileText className="mx-auto h-12 w-12 text-muted-foreground/50 mb-4" />
            <h3 className="text-lg font-medium mb-1">No documents yet</h3>
            <p className="text-muted-foreground mb-4">Create your first document to get started</p>
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="mr-2 h-4 w-4" /> Create Document
            </Button>
          </div>
        ) : viewMode === "grid" ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filteredDocs.map((doc) => (
              <Card key={doc.id} className="cursor-pointer hover:shadow-md transition-shadow group" onClick={() => navigate(`/document/${doc.id}`)}>
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between">
                    <CardTitle className="text-base truncate flex-1">{doc.title}</CardTitle>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                        <Button variant="ghost" size="icon" className="h-8 w-8 opacity-0 group-hover:opacity-100">
                          <MoreVertical className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent>
                        <DropdownMenuItem onClick={(e) => { e.stopPropagation(); setRenameId(doc.id); setRenameTitle(doc.title); }}>
                          <Edit className="mr-2 h-4 w-4" /> Rename
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={(e) => { e.stopPropagation(); setShareDocId(doc.id); }}>
                          <Share2 className="mr-2 h-4 w-4" /> Share
                        </DropdownMenuItem>
                        {doc.role === "owner" && (
                          <DropdownMenuItem className="text-destructive" onClick={(e) => { e.stopPropagation(); deleteDocument(doc.id); }}>
                            <Trash2 className="mr-2 h-4 w-4" /> Delete
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                  <CardDescription className="flex items-center gap-2 text-xs">
                    <Clock className="h-3 w-3" />
                    {format(new Date(doc.updated_at), "MMM d, yyyy")}
                    {getRoleBadge(doc.role)}
                  </CardDescription>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="h-20 bg-muted/50 rounded flex items-center justify-center">
                    <FileText className="h-8 w-8 text-muted-foreground/30" />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <div className="space-y-2">
            {filteredDocs.map((doc) => (
              <div key={doc.id} className="flex items-center gap-4 p-4 rounded-lg border hover:bg-muted/50 cursor-pointer transition-colors" onClick={() => navigate(`/document/${doc.id}`)}>
                <FileText className="h-5 w-5 text-primary" />
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate">{doc.title}</p>
                  <p className="text-xs text-muted-foreground">Updated {format(new Date(doc.updated_at), "MMM d, yyyy 'at' h:mm a")}</p>
                </div>
                {getRoleBadge(doc.role)}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                    <Button variant="ghost" size="icon" className="h-8 w-8">
                      <MoreVertical className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent>
                    <DropdownMenuItem onClick={(e) => { e.stopPropagation(); setRenameId(doc.id); setRenameTitle(doc.title); }}>
                      <Edit className="mr-2 h-4 w-4" /> Rename
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={(e) => { e.stopPropagation(); setShareDocId(doc.id); }}>
                      <Share2 className="mr-2 h-4 w-4" /> Share
                    </DropdownMenuItem>
                    {doc.role === "owner" && (
                      <DropdownMenuItem className="text-destructive" onClick={(e) => { e.stopPropagation(); deleteDocument(doc.id); }}>
                        <Trash2 className="mr-2 h-4 w-4" /> Delete
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Rename Dialog */}
      <Dialog open={!!renameId} onOpenChange={() => setRenameId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename Document</DialogTitle>
          </DialogHeader>
          <Input value={renameTitle} onChange={(e) => setRenameTitle(e.target.value)} onKeyDown={(e) => e.key === "Enter" && renameDocument()} />
          <DialogFooter>
            <Button onClick={renameDocument}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Share Dialog */}
      {shareDocId && (
        <ShareDialog documentId={shareDocId} open={!!shareDocId} onOpenChange={() => setShareDocId(null)} />
      )}
    </div>
  );
}
