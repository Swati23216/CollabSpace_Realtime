
-- Create enum for document roles
CREATE TYPE public.document_role AS ENUM ('owner', 'editor', 'viewer', 'commenter');

-- Create function to update timestamps (if not exists)
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

-- Profiles table
CREATE TABLE public.profiles (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT,
  avatar_url TEXT,
  cursor_color TEXT NOT NULL DEFAULT ('#' || substr(md5(random()::text), 1, 6)),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view profiles" ON public.profiles FOR SELECT USING (true);
CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own profile" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE TRIGGER update_profiles_updated_at BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Auto-create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (user_id, display_name, avatar_url)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', NEW.raw_user_meta_data ->> 'name', split_part(NEW.email, '@', 1)),
    COALESCE(NEW.raw_user_meta_data ->> 'avatar_url', NULL)
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Documents table
CREATE TABLE public.documents (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  title TEXT NOT NULL DEFAULT 'Untitled Document',
  content JSONB DEFAULT '{}',
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  deleted_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;

CREATE TRIGGER update_documents_updated_at BEFORE UPDATE ON public.documents
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Document permissions table
CREATE TABLE public.document_permissions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.document_role NOT NULL DEFAULT 'viewer',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE (document_id, user_id)
);

ALTER TABLE public.document_permissions ENABLE ROW LEVEL SECURITY;

-- Helper function: check if user has access to a document
CREATE OR REPLACE FUNCTION public.user_has_document_access(_user_id UUID, _document_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.documents WHERE id = _document_id AND owner_id = _user_id AND deleted_at IS NULL
  ) OR EXISTS (
    SELECT 1 FROM public.document_permissions WHERE document_id = _document_id AND user_id = _user_id
  )
$$;

-- Helper: get user role for a document
CREATE OR REPLACE FUNCTION public.get_document_role(_user_id UUID, _document_id UUID)
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM public.documents WHERE id = _document_id AND owner_id = _user_id AND deleted_at IS NULL) THEN 'owner'
    ELSE (SELECT role::TEXT FROM public.document_permissions WHERE document_id = _document_id AND user_id = _user_id LIMIT 1)
  END
$$;

-- Documents RLS policies
CREATE POLICY "Users can view documents they have access to" ON public.documents
  FOR SELECT USING (
    deleted_at IS NULL AND (
      owner_id = auth.uid() OR
      EXISTS (SELECT 1 FROM public.document_permissions WHERE document_id = id AND user_id = auth.uid())
    )
  );

CREATE POLICY "Authenticated users can create documents" ON public.documents
  FOR INSERT WITH CHECK (auth.uid() = owner_id);

CREATE POLICY "Owners and editors can update documents" ON public.documents
  FOR UPDATE USING (
    owner_id = auth.uid() OR
    public.get_document_role(auth.uid(), id) = 'editor'
  );

CREATE POLICY "Only owners can delete documents" ON public.documents
  FOR DELETE USING (owner_id = auth.uid());

-- Document permissions RLS policies
CREATE POLICY "Users can view permissions for their documents" ON public.document_permissions
  FOR SELECT USING (
    public.user_has_document_access(auth.uid(), document_id)
  );

CREATE POLICY "Owners can manage permissions" ON public.document_permissions
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM public.documents WHERE id = document_id AND owner_id = auth.uid())
  );

CREATE POLICY "Owners can update permissions" ON public.document_permissions
  FOR UPDATE USING (
    EXISTS (SELECT 1 FROM public.documents WHERE id = document_id AND owner_id = auth.uid())
  );

CREATE POLICY "Owners can delete permissions" ON public.document_permissions
  FOR DELETE USING (
    EXISTS (SELECT 1 FROM public.documents WHERE id = document_id AND owner_id = auth.uid())
  );

-- Document versions table
CREATE TABLE public.document_versions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  content JSONB NOT NULL DEFAULT '{}',
  version_number INT NOT NULL DEFAULT 1,
  label TEXT,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.document_versions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view versions of accessible docs" ON public.document_versions
  FOR SELECT USING (public.user_has_document_access(auth.uid(), document_id));

CREATE POLICY "Editors and owners can create versions" ON public.document_versions
  FOR INSERT WITH CHECK (
    public.get_document_role(auth.uid(), document_id) IN ('owner', 'editor')
  );

-- Comments table
CREATE TABLE public.comments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  text_range JSONB,
  parent_id UUID REFERENCES public.comments(id) ON DELETE CASCADE,
  resolved BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;

CREATE TRIGGER update_comments_updated_at BEFORE UPDATE ON public.comments
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE POLICY "Users can view comments on accessible docs" ON public.comments
  FOR SELECT USING (public.user_has_document_access(auth.uid(), document_id));

CREATE POLICY "Users with access can create comments" ON public.comments
  FOR INSERT WITH CHECK (
    public.get_document_role(auth.uid(), document_id) IN ('owner', 'editor', 'commenter')
  );

CREATE POLICY "Users can update own comments" ON public.comments
  FOR UPDATE USING (user_id = auth.uid());

CREATE POLICY "Users can delete own comments" ON public.comments
  FOR DELETE USING (user_id = auth.uid());

-- Notifications table
CREATE TABLE public.notifications (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT,
  data JSONB DEFAULT '{}',
  read BOOLEAN NOT NULL DEFAULT false,
  link TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own notifications" ON public.notifications
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can update own notifications" ON public.notifications
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Authenticated users can create notifications" ON public.notifications
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

-- Indexes for performance
CREATE INDEX idx_documents_owner ON public.documents(owner_id);
CREATE INDEX idx_documents_deleted ON public.documents(deleted_at) WHERE deleted_at IS NULL;
CREATE INDEX idx_doc_permissions_document ON public.document_permissions(document_id);
CREATE INDEX idx_doc_permissions_user ON public.document_permissions(user_id);
CREATE INDEX idx_doc_versions_document ON public.document_versions(document_id);
CREATE INDEX idx_comments_document ON public.comments(document_id);
CREATE INDEX idx_comments_parent ON public.comments(parent_id);
CREATE INDEX idx_notifications_user ON public.notifications(user_id);
CREATE INDEX idx_notifications_unread ON public.notifications(user_id) WHERE read = false;

-- Full-text search on documents
ALTER TABLE public.documents ADD COLUMN search_vector tsvector
  GENERATED ALWAYS AS (to_tsvector('english', coalesce(title, ''))) STORED;
CREATE INDEX idx_documents_search ON public.documents USING GIN(search_vector);

-- Enable realtime for documents and presence
ALTER PUBLICATION supabase_realtime ADD TABLE public.documents;
ALTER PUBLICATION supabase_realtime ADD TABLE public.comments;
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
