import { importError } from "../correspondence/import-result";

export function MailboxErrorsUi3b({ folderError, searchError }: { folderError: unknown; searchError: unknown }) {
  return <div className="space-y-2">
    {Boolean(folderError) && <p role="alert" className="break-words text-sm text-destructive">
      读取邮箱文件夹：{importError(folderError)} 可手填文件夹继续搜索，或重新读取文件夹。
    </p>}
    {Boolean(searchError) && <p role="alert" className="break-words text-sm text-destructive">
      搜索邮件：{importError(searchError)}
    </p>}
  </div>;
}
