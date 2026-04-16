import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { FileText, Users, Shield, History, MessageSquare, Search, Zap, Globe, ArrowRight } from "lucide-react";

const features = [
  { icon: Users, title: "Real-Time Collaboration", description: "Edit documents simultaneously with your team. See live cursors and presence indicators." },
  { icon: Shield, title: "Role-Based Access", description: "Granular permissions — Owner, Editor, Viewer, and Commenter roles per document." },
  { icon: History, title: "Version History", description: "Automatic snapshots and manual save points. Restore any previous version instantly." },
  { icon: MessageSquare, title: "Threaded Comments", description: "Add inline comments, reply in threads, and resolve discussions." },
  { icon: Search, title: "Full-Text Search", description: "Search across all your documents by title and content instantly." },
  { icon: Globe, title: "Offline Awareness", description: "Visual indicators when connection is lost. Changes sync automatically on reconnect." },
];

export default function Landing() {
  const navigate = useNavigate();
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-background">
      {/* Nav */}
      <nav className="border-b">
        <div className="container mx-auto flex items-center justify-between h-16 px-4">
          <div className="flex items-center gap-2">
            <FileText className="h-6 w-6 text-primary" />
            <span className="text-xl font-bold">CollabDocs</span>
          </div>
          <Button onClick={() => navigate(user ? "/dashboard" : "/auth")}>
            {user ? "Go to Dashboard" : "Get Started"} <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        </div>
      </nav>

      {/* Hero */}
      <section className="py-24 px-4">
        <div className="container mx-auto text-center max-w-3xl">
          <div className="inline-flex items-center gap-2 bg-primary/10 text-primary rounded-full px-4 py-1.5 text-sm font-medium mb-6">
            <Zap className="h-4 w-4" /> Production-Ready Collaboration Platform
          </div>
          <h1 className="text-5xl font-bold tracking-tight mb-6">
            Collaborate on Documents in <span className="text-primary">Real-Time</span>
          </h1>
          <p className="text-xl text-muted-foreground mb-8 max-w-2xl mx-auto">
            A secure, scalable platform for simultaneous document editing with presence awareness, threaded comments, version history, and granular permissions.
          </p>
          <div className="flex items-center justify-center gap-4">
            <Button size="lg" onClick={() => navigate(user ? "/dashboard" : "/auth")}>
              Start Collaborating <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
            <Button size="lg" variant="outline" onClick={() => document.getElementById("features")?.scrollIntoView({ behavior: "smooth" })}>
              See Features
            </Button>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="py-20 px-4 bg-muted/50">
        <div className="container mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold mb-3">Everything You Need</h2>
            <p className="text-muted-foreground max-w-xl mx-auto">Built with modern full-stack best practices for remote teams, educators, creators, and startups.</p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {features.map((f) => (
              <Card key={f.title} className="border-0 shadow-sm hover:shadow-md transition-shadow">
                <CardContent className="p-6">
                  <div className="h-10 w-10 bg-primary/10 rounded-lg flex items-center justify-center mb-4">
                    <f.icon className="h-5 w-5 text-primary" />
                  </div>
                  <h3 className="font-semibold mb-2">{f.title}</h3>
                  <p className="text-sm text-muted-foreground">{f.description}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Tech Stack */}
      <section className="py-20 px-4">
        <div className="container mx-auto text-center max-w-3xl">
          <h2 className="text-3xl font-bold mb-3">Production-Grade Stack</h2>
          <p className="text-muted-foreground mb-8">Built with the technologies that power modern web applications.</p>
          <div className="flex flex-wrap justify-center gap-3">
            {["React 18", "TypeScript", "Tailwind CSS", "Tiptap Editor", "Supabase", "PostgreSQL", "Real-time WebSockets", "Row-Level Security"].map((tech) => (
              <span key={tech} className="px-4 py-2 bg-muted rounded-full text-sm font-medium">{tech}</span>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 px-4 bg-primary text-primary-foreground">
        <div className="container mx-auto text-center max-w-2xl">
          <h2 className="text-3xl font-bold mb-4">Ready to Collaborate?</h2>
          <p className="text-primary-foreground/80 mb-8">Create your free account and start editing documents together in seconds.</p>
          <Button size="lg" variant="secondary" onClick={() => navigate(user ? "/dashboard" : "/auth")}>
            Get Started Free <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t py-8 px-4">
        <div className="container mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-primary" />
            <span className="font-semibold">CollabDocs</span>
          </div>
          <p className="text-sm text-muted-foreground">© 2026 CollabDocs. Built with modern engineering practices.</p>
        </div>
      </footer>
    </div>
  );
}
