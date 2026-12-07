//! Example of a read-only business use case shared with other project interfaces.

#[derive(Debug, PartialEq, Eq)]
pub enum LookupError {
    InvalidId,
    NotFound,
}

#[derive(Debug, PartialEq, Eq)]
pub struct Report {
    pub id: &'static str,
    pub available: bool,
}

pub fn report_status(id: &str) -> Result<Report, LookupError> {
    if id.is_empty()
        || !id
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-')
    {
        return Err(LookupError::InvalidId);
    }
    if id != "sample-report" {
        return Err(LookupError::NotFound);
    }
    Ok(Report {
        id: "sample-report",
        available: true,
    })
}
