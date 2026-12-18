import { createProjectSchema, createWellSchema, type Project } from "@drilling/contracts/projects"
import { Button } from "@drilling/ui/components/button"
import { useForm } from "@tanstack/react-form"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Plus } from "lucide-react"
import { createProject, createWell, projectError } from "./api"

export function CreateForm({
  project,
  onCreated,
}: {
  project?: Project
  onCreated: (id: string) => void
}) {
  const client = useQueryClient()
  const label = project ? "well" : "project"
  const save = useMutation({
    mutationFn: async (draft: { name: string; type: string; designation: string }) => {
      if (!project) return createProject(createProjectSchema.parse({ name: draft.name }))
      return createWell(
        project.id,
        createWellSchema.parse({ ...draft, designation: draft.designation || null }),
      )
    },
    retry: false,
    onSuccess: async (item) => {
      const key = project ? ["project-wells", project.id] : ["projects"]
      await client.invalidateQueries({ queryKey: key })
      if (project) await client.invalidateQueries({ queryKey: ["inventory-wells"] })
      onCreated(item.id)
    },
  })
  const form = useForm({
    defaultValues: { name: "", type: "", designation: "" },
    onSubmit: ({ value, formApi }) => {
      if (save.isPending) return
      save.mutate(value, { onSuccess: () => formApi.reset() })
    },
  })
  return (
    <form
      className="panel grid content-start gap-4 p-4"
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <h2 className="font-semibold">New {label}</h2>
      {project && <p className="break-words text-muted-foreground">Project · {project.name}</p>}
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
          <label className="grid gap-1">
            {project ? "Well" : "Project"} name
            <input
              className="control w-full"
              required
              maxLength={128}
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
      {save.isError && (
        <p role="alert" className="text-destructive">
          {projectError(save.error)}
        </p>
      )}
      {save.isSuccess && (
        <p role="status" className="break-words text-muted-foreground">
          Created {save.data.name}.
        </p>
      )}
      <Button
        type="submit"
        className="bg-primary px-3 text-primary-foreground hover:bg-primary/90"
        disabled={save.isPending}
      >
        <Plus size={16} />
        {save.isPending ? "Saving…" : `Create ${label}`}
      </Button>
    </form>
  )
}
