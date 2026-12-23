import { APP_NAME } from '@/shared';

/** The files that tell Outlook and Word about the add-ins. An admin gives them to Microsoft 365. */
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const icon = (base: string, n: number) => `${base}/icons/${n}.png`;
const head = (base: string, id: string, name: string, text: string) => `<Id>${id}</Id>
  <Version>1.0.0.0</Version>
  <ProviderName>${esc(APP_NAME)}</ProviderName>
  <DefaultLocale>en-US</DefaultLocale>
  <DisplayName DefaultValue="${esc(name)}"/>
  <Description DefaultValue="${esc(text)}"/>
  <IconUrl DefaultValue="${icon(base, 64)}"/>
  <HighResolutionIconUrl DefaultValue="${icon(base, 128)}"/>
  <SupportUrl DefaultValue="${base}/settings/apps"/>
  <AppDomains><AppDomain>${esc(new URL(base).origin)}</AppDomain></AppDomains>`;
const icons = '<Icon><bt:Image size="16" resid="Icon.16"/><bt:Image size="32" resid="Icon.32"/><bt:Image size="80" resid="Icon.80"/></Icon>';
const button = (pane: string) => `<Control xsi:type="Button" id="openPane"><Label resid="Button.Label"/><Supertip><Title resid="Button.Label"/><Description resid="Button.Text"/></Supertip>${icons}<Action xsi:type="ShowTaskpane">${pane}<SourceLocation resid="Pane.Url"/></Action></Control>`;
const resources = (base: string, url: string, text: string) => `<Resources>
      <bt:Images>${[16, 32, 80].map((n) => `<bt:Image id="Icon.${n}" DefaultValue="${icon(base, n)}"/>`).join('')}</bt:Images>
      <bt:Urls><bt:Url id="Pane.Url" DefaultValue="${url}"/></bt:Urls>
      <bt:ShortStrings><bt:String id="Group.Label" DefaultValue="${esc(APP_NAME)}"/><bt:String id="Button.Label" DefaultValue="${esc(APP_NAME)}"/></bt:ShortStrings>
      <bt:LongStrings><bt:String id="Button.Text" DefaultValue="${esc(text)}"/></bt:LongStrings>
    </Resources>`;
const NS = 'xmlns="http://schemas.microsoft.com/office/appforoffice/1.1" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:bt="http://schemas.microsoft.com/office/officeappbasictypes/1.0"';

export function outlookManifest(base: string): string {
  const url = `${base}/addin/outlook`, text = 'Sign an attachment or send it for signature, without leaving your email.';
  return `<?xml version="1.0" encoding="UTF-8"?>
<OfficeApp ${NS} xmlns:mailappor="http://schemas.microsoft.com/office/mailappversionoverrides/1.0" xsi:type="MailApp">
  ${head(base, '7f0c3a52-94a1-4d6e-8b1f-2c5de0b7a641', `${APP_NAME} for Outlook`, text)}
  <Hosts><Host Name="Mailbox"/></Hosts>
  <Requirements><Sets><Set Name="Mailbox" MinVersion="1.8"/></Sets></Requirements>
  <FormSettings><Form xsi:type="ItemRead"><DesktopSettings><SourceLocation DefaultValue="${url}"/><RequestedHeight>450</RequestedHeight></DesktopSettings></Form></FormSettings>
  <Permissions>ReadItem</Permissions>
  <Rule xsi:type="ItemIs" ItemType="Message" FormType="Read"/>
  <DisableEntityHighlighting>false</DisableEntityHighlighting>
  <VersionOverrides xmlns="http://schemas.microsoft.com/office/mailappversionoverrides" xsi:type="VersionOverridesV1_0">
    <Requirements><bt:Sets DefaultMinVersion="1.8"><bt:Set Name="Mailbox"/></bt:Sets></Requirements>
    <Hosts><Host xsi:type="MailHost"><DesktopFormFactor><ExtensionPoint xsi:type="MessageReadCommandSurface"><OfficeTab id="TabDefault"><Group id="group"><Label resid="Group.Label"/>${button('')}</Group></OfficeTab></ExtensionPoint></DesktopFormFactor></Host></Hosts>
    ${resources(base, url, text)}
  </VersionOverrides>
</OfficeApp>
`;
}
export function wordManifest(base: string): string {
  const url = `${base}/addin/word`, text = 'Compare a contract with the rules of your team, negotiate it or send it for signature.';
  return `<?xml version="1.0" encoding="UTF-8"?>
<OfficeApp ${NS} xsi:type="TaskPaneApp">
  ${head(base, 'c1b8e6d4-2f37-4a9c-9e05-6a4f81d3b72e', `${APP_NAME} for Word`, text)}
  <Hosts><Host Name="Document"/></Hosts>
  <Requirements><Sets DefaultMinVersion="1.4"><Set Name="WordApi" MinVersion="1.4"/></Sets></Requirements>
  <DefaultSettings><SourceLocation DefaultValue="${url}"/></DefaultSettings>
  <Permissions>ReadWriteDocument</Permissions>
  <VersionOverrides xmlns="http://schemas.microsoft.com/office/taskpaneappversionoverrides" xsi:type="VersionOverridesV1_0">
    <Hosts><Host xsi:type="Document"><DesktopFormFactor><ExtensionPoint xsi:type="PrimaryCommandSurface"><OfficeTab id="TabHome"><Group id="group"><Label resid="Group.Label"/>${icons}${button('<TaskpaneId>pane</TaskpaneId>')}</Group></OfficeTab></ExtensionPoint></DesktopFormFactor></Host></Hosts>
    ${resources(base, url, text)}
  </VersionOverrides>
</OfficeApp>
`;
}
