import {
  createProjectSchema,
  createWellSchema,
  type Project,
  type Well,
} from "@drilling/contracts/projects"
import { operationalDate } from "@drilling/contracts/rigs"
import { Button } from "@drilling/ui/components/button"
import { useForm } from "@tanstack/react-form"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Plus } from "lucide-react"
import { createProject, createWell, projectError, saveSetup } from "./api"
import { emptyRig, RigFields, rigErrors, rigPayload } from "./rig-fields"

export function SetupForm({
  creation,
  edit,
  project,
  onCreated,
}: {
  creation?: { unit: string; pending: (value: boolean) => void; cancel: () => void }
  edit?: {
    row: Project | Well
    lock: string
    remove: boolean
    consumed: () => void
    pending: (value: boolean) => void
  }
  project?: Project
  onCreated: (id: string) => void
}) {
  const client = useQueryClient()
  const label = project ? "well" : "project"
  const save = useMutation({
    mutationFn: async ({
      rig,
      effective_from,
      ...draft
    }: {
      name: string
      type: string
      designation: string
      rig: ReturnType<typeof emptyRig>
      effective_from: string
    }) => {
      if (edit) return saveSetup(edit.row, edit.lock, edit.remove ? undefined : draft)
      if (!project) return createProject(createProjectSchema.parse({ name: draft.name }))
      return createWell(
        project.id,
        createWellSchema.parse({
          ...draft,
          rig: rigPayload(rig),
          effective_from: effective_from || undefined,
          designation: draft.designation || null,
        }),
      )
    },
    retry: false,
    onMutate: () => (edit ?? creation)?.pending(true),
    onSettled: () => (edit ?? creation)?.pending(false),
    onSuccess: async (item) => {
      edit?.consumed()
      const key = project ? ["project-wells", project.id] : ["projects"]
      await client.invalidateQueries({ queryKey: key })
      if (project && !edit)
        await client.invalidateQueries({ queryKey: ["project-rigs", project.id] })
      if (project || edit) await client.invalidateQueries({ queryKey: ["inventory-wells"] })
      if (edit && !project) await client.invalidateQueries({ queryKey: ["project-products"] })
      onCreated(item.id)
    },
  })
  const well = edit && "project_id" in edit.row ? edit.row : undefined
  const form = useForm({
    defaultValues: {
      rig: emptyRig(creation?.unit ?? ""),
      effective_from: "",
      name: edit?.row.name ?? "",
      type: String(well?.type ?? ""),
      designation: String(well?.designation ?? ""),
    },
    onSubmit: ({ value, formApi }) => {
      if (save.isPending) return
      save.mutate(value, { onSuccess: () => formApi.reset() })
    },
  })
  return (
    <form
      className={creation ? "grid content-start gap-5" : "panel grid content-start gap-4 p-4"}
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      {!edit && !creation && (
        <h2 className="font-semibold">{project ? "Well Information" : "New project"}</h2>
      )}
      {project && !creation && (
        <p className="break-words text-muted-foreground">Project · {project.name}</p>
      )}
      {edit?.remove ? (
        <p>
          Remove {edit.row.name}? Records with dependencies cannot be removed. History is preserved.
        </p>
      ) : (
        <div className={creation && project ? "grid gap-4 sm:grid-cols-2" : "grid gap-4"}>
          {creation && project && (
            <div className="grid gap-1 sm:col-span-2">
              <span className="font-medium">Project</span>
              <div className="control flex items-center break-words bg-muted/40">
                {project.name}
              </div>
            </div>
          )}
          <form.Field
            name="name"
            validators={{
              onChange: ({ value }) =>
                createProjectSchema.shape.name.safeParse(value).success
                  ? undefined
                  : "Enter a name of 1–128 characters.",
            }}
          >
            {(field) => (
              <label className="grid content-start gap-1">
                {project ? "Well" : "Project"} name
                <input
                  className="control w-full"
                  required
                  maxLength={128}
                  placeholder={project ? "e.g. PYW-24ST1" : undefined}
                  disabled={save.isPending}
                  value={field.state.value}
                  onChange={(event) => field.handleChange(event.target.value)}
                  onBlur={field.handleBlur}
                  aria-invalid={!field.state.meta.isValid}
                />
                {field.state.meta.errors[0] && (
                  <span role="alert" className="text-xs text-destructive">
                    {field.state.meta.errors[0]}
                  </span>
                )}
              </label>
            )}
          </form.Field>
          {project && (
            <>
              <form.Field name="type">
                {(field) => (
                  <label className="grid gap-1">
                    Well type
                    <select
                      className="control w-full"
                      required
                      disabled={save.isPending}
                      value={field.state.value}
                      onChange={(event) => field.handleChange(event.target.value)}
                    >
                      <option value="">Select type</option>
                      {createWellSchema.shape.type.options.map((type) => (
                        <option key={type} value={type}>
                          {type}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </form.Field>
              <form.Field name="designation">
                {(field) => (
                  <label className="grid gap-1">
                    Designation (optional)
                    <select
                      className="control w-full"
                      disabled={save.isPending}
                      value={field.state.value}
                      onChange={(event) => field.handleChange(event.target.value)}
                    >
                      <option value="">Unspecified</option>
                      {createWellSchema.shape.designation.unwrap().options.map((item) => (
                        <option key={item} value={item}>
                          {item.replaceAll("_", " ")}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </form.Field>
            </>
          )}
        </div>
      )}
      {creation && project && (
        <fieldset disabled={save.isPending} className="grid min-w-0 gap-4">
          <form.Field name="rig" validators={{ onChange: ({ value }) => rigErrors(value) }}>
            {(field) => (
              <RigFields
                unit={creation.unit}
                value={field.state.value}
                change={(next) => {
                  field.handleChange(next)
                  if (!rigPayload(next)) form.resetField("effective_from")
                }}
              />
            )}
          </form.Field>
          <form.Subscribe selector={(state) => !!rigPayload(state.values.rig)}>
            {(assigned) =>
              assigned && (
                <form.Field
                  name="effective_from"
                  validators={{
                    onChange: ({ value }) =>
                      !operationalDate.safeParse(value).success
                        ? "Enter a valid start date."
                        : undefined,
                  }}
                >
                  {(field) => (
                    <label className="grid gap-1">
                      Assignment effective date
                      <input
                        className="control"
                        required
                        type="date"
                        value={field.state.value}
                        onChange={(e) => field.handleChange(e.target.value)}
                      />
                      <span className="text-xs text-destructive">{field.state.meta.errors[0]}</span>
                    </label>
                  )}
                </form.Field>
              )
            }
          </form.Subscribe>
        </fieldset>
      )}
      {save.isError && (
        <p role="alert" className="text-destructive">
          {projectError(save.error)}
        </p>
      )}
      {!edit && save.isSuccess && "name" in save.data && (
        <p role="status" className="break-words text-muted-foreground">
          Created {save.data.name}.
        </p>
      )}
      <div className={creation ? "flex justify-end gap-2 border-t pt-4" : "flex justify-end gap-2"}>
        {creation && (
          <Button type="button" disabled={save.isPending} onClick={creation.cancel}>
            Cancel
          </Button>
        )}
        <Button
          type="submit"
          className="bg-primary px-3 text-primary-foreground hover:bg-primary/90"
          disabled={save.isPending}
        >
          {!edit && !creation && <Plus size={16} />}
          {save.isPending
            ? "Saving…"
            : edit?.remove
              ? "Confirm removal"
              : edit
                ? "Save changes"
                : `Create ${label}`}
        </Button>
      </div>
    </form>
  )
}
