import openpyxl
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.styles import Font, PatternFill
from openpyxl.utils import get_column_letter

counties = ["Mombasa","Kwale","Kilifi","Tana River","Lamu","Taita Taveta","Garissa","Wajir","Mandera",
"Marsabit","Isiolo","Meru","Tharaka-Nithi","Embu","Kitui","Machakos","Makueni","Nyandarua","Nyeri",
"Kirinyaga","Murang'a","Kiambu","Turkana","West Pokot","Samburu","Trans Nzoia","Uasin Gishu",
"Elgeyo-Marakwet","Nandi","Baringo","Laikipia","Nakuru","Narok","Kajiado","Kericho","Bomet",
"Kakamega","Vihiga","Bungoma","Busia","Siaya","Kisumu","Homa Bay","Migori","Kisii","Nyamira","Nairobi"]
levels = ["High Court station","Magistrate station","Specialised court","County CUC"]
institutions = ["Judiciary","ODPP","Police (NPS)","Prisons (KPS)","Probation (PACS)",
"Children services (DCS)","Office of the AG / DOJ","Law Society / Bar","Civil society",
"Community / special-interest rep","Other"]

wb = openpyxl.Workbook()
ws = wb.active
ws.title = "CUCs"
headers = ["name","county","level","station","chair","members","status"] + institutions
ws.append(headers)
fill = PatternFill("solid", fgColor="0F5C4C")
for cell in ws[1]:
    cell.font = Font(bold=True, color="FFFFFF")
    cell.fill = fill

lists = wb.create_sheet("lists")
lists.sheet_state = "hidden"
for i, c in enumerate(counties, start=1):
    lists.cell(row=i, column=1, value=c)       # A: counties
for i, l in enumerate(levels, start=1):
    lists.cell(row=i, column=2, value=l)       # B: levels
lists.cell(row=1, column=3, value="Yes")       # C: yes/no
lists.cell(row=2, column=3, value="No")
lists.cell(row=1, column=4, value="active")    # D: status
lists.cell(row=2, column=4, value="inactive")

MAXROW = 500
def add_dv(formula, col_letter):
    dv = DataValidation(type="list", formula1=formula, allow_blank=True)
    ws.add_data_validation(dv)
    dv.add(f"{col_letter}2:{col_letter}{MAXROW}")

add_dv(f"lists!$A$1:$A${len(counties)}", "B")   # county
add_dv(f"lists!$B$1:$B${len(levels)}", "C")     # level
add_dv("lists!$D$1:$D$2", "G")                  # status
for idx in range(len(institutions)):            # institution Yes/No columns start at H (8)
    add_dv("lists!$C$1:$C$2", get_column_letter(8 + idx))

ws.column_dimensions['A'].width = 28
ws.column_dimensions['B'].width = 14
ws.column_dimensions['C'].width = 18
ws.column_dimensions['D'].width = 20
ws.column_dimensions['E'].width = 18
ws.freeze_panes = "A2"

wb.save("/home/claude/cuc-connect/src/template.xlsx")
print("template written, columns:", len(headers))
