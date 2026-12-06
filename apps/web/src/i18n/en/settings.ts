// The Settings page (D78): the interface language and the theme.
import type { MessageCatalog } from "panel-frame-ui";

export const settings = {
  "settings.title": "Settings",
  "settings.description": "How sky-brain looks, and the language it speaks.",
  "settings.language": "Language",
  "settings.languageHint":
    "Titles, buttons and menus change. What you and your agents write stays as written. Saved on your account, so your other devices follow.",
  "settings.theme": "Theme",
  "settings.themeHint": "Light, dark, or the same as your device.",
  "settings.palette": "Color palette",
  "settings.paletteHint":
    "One for dark and one for light. The theme switches between them. Kept in this browser.",
  "settings.paletteNight": "Constellation Night",
  "settings.paletteDawn": "Dawn Star Chart",
  "team.ownerRequired": "Owner access needed",
  "team.ownerOnly": "Only a workspace owner can invite people.",
  "team.title": "Team",
  "team.description":
    "Invite people to share this workspace. Owners can invite editors or viewers.",
  "team.workspace": "Workspace",
  "team.inviteSomeone": "Invite someone",
  "team.email": "Email address",
  "team.access": "Access",
  "team.editor": "Editor: can add and change shared work",
  "team.viewer": "Viewer: can read shared work",
  "team.identityAccess": "Identity access",
  "team.allIdentities": "All identities",
  "team.identityHelp":
    "Choose one or more identities, or keep All identities selected.",
  "team.mailHelp":
    "Invitation emails send when the server's Resend key and verified sender are configured.",
  "team.creating": "Creating…",
  "team.create": "Create invitation",
  "team.members": "People with access",
  "team.ownerName": "Owner",
  "team.noIdentities": "No identities",
  "team.unnamedMember": "Unnamed account",
  "team.noMembers": "No people have access yet.",
  "team.membersFailed": "Couldn’t load people with access.",
  "team.pending": "Pending invitations",
  "team.loading": "Loading…",
  "team.empty": "No pending invitations.",
  "team.identity": "identity",
  "team.unsent": "email not sent",
  "team.sending": "Sending…",
  "team.resend": "Send again",
  "team.send": "Send email",
  "team.cancel": "Cancel",
  "team.cancelled": "Invitation cancelled.",
  "team.accepted": "The invitation was accepted before it could be cancelled.",
  "team.sent": "Invitation emailed to {email}.",
  "team.sentHelp":
    "Invitation emailed to {email}. They can use the link and sign in with this verified email to join.",
  "team.saved":
    "Invitation saved for {email}, but no email was sent. Configure the mail settings, then choose Send email below.",
  "team.createdDate": "created {date}",
  "team.emailedDate": "emailed {date}",
  "team.editorName": "Editor",
  "team.viewerName": "Viewer",
} as const satisfies MessageCatalog;
