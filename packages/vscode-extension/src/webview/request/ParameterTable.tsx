import type { ReactElement } from "react";
import type { ApiParameter } from "@ejfasting/webapi-spec";
import { parameterType } from "../../shared/webapiTester/requestForm";
import { DataTable } from "../components/DataTable";
import { Note, RequiredMark } from "../components/Status";

/** Props for {@link ParameterTable}. */
export interface ParameterTableProps {
  /** Makes input ids unique when a page has more than one table. */
  readonly idPrefix: string;
  readonly parameters: readonly ApiParameter[];
  /** The typed values, by parameter name. */
  readonly values: Readonly<Record<string, string>>;
  readonly onChange: (name: string, value: string) => void;
  /** What to say when there are no parameters. */
  readonly empty: string;
}

/**
 * A table of parameters with an input for each. The caller adds the heading.
 * @param props - The parameters, their values and the change handler.
 * @returns The table, or a message when there are no parameters.
 */
export function ParameterTable({
  idPrefix,
  parameters,
  values,
  onChange,
  empty,
}: ParameterTableProps): ReactElement {
  if (parameters.length === 0) {
    return <Note>{empty}</Note>;
  }
  const inputId = (parameter: ApiParameter): string =>
    `${idPrefix}-${parameter.in}-${parameter.name}`;

  return (
    <DataTable
      className="params"
      rows={parameters}
      rowKey={(parameter) => `${parameter.in}:${parameter.name}`}
      columns={[
        {
          header: "Name",
          cell: (parameter) => <ParameterName id={inputId(parameter)} parameter={parameter} />,
        },
        {
          header: "Value",
          cell: (parameter) => (
            <ParameterInput
              id={inputId(parameter)}
              parameter={parameter}
              value={values[parameter.name] ?? ""}
              onChange={(value) => onChange(parameter.name, value)}
            />
          ),
        },
        {
          header: "Description",
          className: "description",
          cell: (parameter) => (
            <span id={`${inputId(parameter)}-description`}>{parameter.description}</span>
          ),
        },
      ]}
    />
  );
}

/**
 * The parameter's name as the label of its input, with where it goes and its type.
 * @param props - The input's ID and the parameter.
 * @returns The name cell's content.
 */
function ParameterName({
  id,
  parameter,
}: {
  readonly id: string;
  readonly parameter: ApiParameter;
}): ReactElement {
  return (
    <>
      <label htmlFor={id} className="mono">
        {parameter.name}
        {parameter.required && <RequiredMark />}
      </label>
      <div className="hint">
        {parameter.in} · {parameterType(parameter)}
      </div>
    </>
  );
}

/** Props for {@link ParameterInput}. */
interface ParameterInputProps {
  readonly id: string;
  readonly parameter: ApiParameter;
  readonly value: string;
  readonly onChange: (value: string) => void;
}

/**
 * A drop-down for enums and booleans, otherwise a text box.
 * @param props - The input's ID, the parameter, its value and the change handler.
 * @returns The input element.
 */
function ParameterInput({ id, parameter, value, onChange }: ParameterInputProps): ReactElement {
  const common = {
    id,
    className: "input mono",
    value,
    "aria-required": parameter.required,
    "aria-describedby": `${id}-description`,
  };
  if (parameter.enum !== undefined || parameter.type === "boolean") {
    const options = parameter.enum?.map(String) ?? ["true", "false"];
    return (
      <select {...common} onChange={(event) => onChange(event.target.value)}>
        <option value="">{parameter.required ? "Choose..." : "(not set)"}</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    );
  }
  return (
    <input
      {...common}
      type="text"
      inputMode={
        parameter.type === "integer" || parameter.type === "number" ? "numeric" : undefined
      }
      placeholder={parameter.type === "array" ? "Comma-separated values" : undefined}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}
