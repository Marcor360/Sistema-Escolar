import { DefaultNamingStrategy, NamingStrategyInterface } from 'typeorm';

const snakeCase = (texto: string): string =>
  texto
    .replace(/([A-Z])([A-Z])([a-z])/g, '$1_$2$3')
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toLowerCase();

/** Nombres snake_case en correspondencia 1:1 con database/{mysql,sqlserver}/schema.sql. */
export class SnakeNamingStrategy extends DefaultNamingStrategy implements NamingStrategyInterface {
  tableName(className: string, customName?: string): string {
    return customName || snakeCase(className);
  }

  columnName(propertyName: string, customName: string | undefined, embeddedPrefixes: string[]): string {
    return snakeCase(embeddedPrefixes.concat('').join('_')) + (customName || snakeCase(propertyName));
  }

  relationName(propertyName: string): string {
    return snakeCase(propertyName);
  }

  joinColumnName(relationName: string, referencedColumnName: string): string {
    return snakeCase(`${relationName}_${referencedColumnName}`);
  }

  joinTableName(firstTable: string, secondTable: string, firstProperty: string): string {
    return snakeCase(`${firstTable}_${firstProperty.replace(/\./g, '_')}_${secondTable}`);
  }

  joinTableColumnName(table: string, property: string, column?: string): string {
    return snakeCase(`${table}_${column || property}`);
  }
}
