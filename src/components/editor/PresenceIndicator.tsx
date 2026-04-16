import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Users } from "lucide-react";

interface PresenceUser {
  user_id: string;
  display_name: string;
  cursor_color: string;
}

interface PresenceIndicatorProps {
  users: PresenceUser[];
}

export default function PresenceIndicator({ users }: PresenceIndicatorProps) {
  if (users.length === 0) return null;

  return (
    <div className="flex items-center gap-1 mr-2">
      <Users className="h-4 w-4 text-muted-foreground" />
      <div className="flex -space-x-2">
        {users.slice(0, 5).map((u) => (
          <Tooltip key={u.user_id}>
            <TooltipTrigger asChild>
              <div
                className="h-7 w-7 rounded-full border-2 border-background flex items-center justify-center text-xs font-medium text-primary-foreground"
                style={{ backgroundColor: u.cursor_color }}
              >
                {u.display_name?.[0]?.toUpperCase() || "?"}
              </div>
            </TooltipTrigger>
            <TooltipContent>{u.display_name}</TooltipContent>
          </Tooltip>
        ))}
        {users.length > 5 && (
          <div className="h-7 w-7 rounded-full border-2 border-background bg-muted flex items-center justify-center text-xs font-medium">
            +{users.length - 5}
          </div>
        )}
      </div>
    </div>
  );
}
