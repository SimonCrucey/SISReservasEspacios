using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SISReservas.Api.Migrations
{
    /// <inheritdoc />
    public partial class AmpliarGestionEspacios : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "Capacidad",
                table: "Espacios",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Descripcion",
                table: "Espacios",
                type: "nvarchar(1000)",
                maxLength: 1000,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<Guid>(
                name: "ReferenciaAuditoria",
                table: "Espacios",
                type: "uniqueidentifier",
                nullable: false,
                defaultValueSql: "NEWID()");

            migrationBuilder.AddColumn<string>(
                name: "Ubicacion",
                table: "Espacios",
                type: "nvarchar(200)",
                maxLength: 200,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<Guid>(
                name: "Version",
                table: "Espacios",
                type: "uniqueidentifier",
                nullable: false,
                defaultValueSql: "NEWID()");

            migrationBuilder.CreateIndex(
                name: "IX_Espacios_ReferenciaAuditoria",
                table: "Espacios",
                column: "ReferenciaAuditoria",
                unique: true);

            migrationBuilder.AddCheckConstraint(
                name: "CK_Espacios_Capacidad",
                table: "Espacios",
                sql: "[Capacidad] IS NULL OR ([Capacidad] >= 1 AND [Capacidad] <= 100000)");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Espacios_ReferenciaAuditoria",
                table: "Espacios");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Espacios_Capacidad",
                table: "Espacios");

            migrationBuilder.DropColumn(
                name: "Capacidad",
                table: "Espacios");

            migrationBuilder.DropColumn(
                name: "Descripcion",
                table: "Espacios");

            migrationBuilder.DropColumn(
                name: "ReferenciaAuditoria",
                table: "Espacios");

            migrationBuilder.DropColumn(
                name: "Ubicacion",
                table: "Espacios");

            migrationBuilder.DropColumn(
                name: "Version",
                table: "Espacios");
        }
    }
}
